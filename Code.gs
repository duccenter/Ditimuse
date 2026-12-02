/* DitiMuse · Google Apps Script V8. Store secrets in Script Properties, never GitHub. */
var DITI = {
  bot: 'ditisupport_bot', page: 'https://www.facebook.com/diticomsvnam',
  keys: ['license_id', 'key', 'state', 'telegram_id', 'device_id', 'issued_at', 'last_verified_at', 'admin_id', 'note'],
  requests: ['request_id', 'telegram_id', 'device_id', 'proof_file_id', 'state', 'created_at', 'license_id', 'reviewed_by', 'proof_update_id'],
  outbox: ['event_id', 'chat_id', 'method', 'payload', 'state', 'attempts', 'next_try', 'created_at', 'lease_at'],
  audit: ['at', 'admin_id', 'action', 'license_id', 'telegram_id'],
  inbox: ['update_id', 'payload', 'state', 'attempts', 'next_try', 'created_at', 'lease_at']
};

function fail_(code) { throw { ditiCode: code }; }
function now_() { return Math.floor(Date.now() / 1000); }
function properties_() { return PropertiesService.getScriptProperties(); }
function admins_() {
  return (properties_().getProperty('TELEGRAM_ADMIN_IDS') || '').split(',').map(function (v) { return v.trim(); })
    .filter(function (v) { return /^\d{1,16}$/.test(v); });
}
function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) fail_('BUSY');
  try { return fn(); } finally { lock.releaseLock(); }
}
function workbook_() {
  var id = properties_().getProperty('SPREADSHEET_ID');
  if (!id) fail_('NOT_CONFIGURED');
  return SpreadsheetApp.openById(id);
}
function table_(name, columns) {
  var sheet = workbook_().getSheetByName(name);
  if (!sheet) fail_('SHEET_CONFIG');
  var rows = sheet.getDataRange().getValues();
  if (!rows.length || columns.some(function (v, i) { return rows[0][i] !== v; })) fail_('SHEET_CONFIG');
  // Preserve physical row indexes; blank rows must never shift a write onto another key.
  return { sheet: sheet, rows: rows.slice(1) };
}
function writeRow_(table, index, row) { table.sheet.getRange(index + 2, 1, 1, row.length).setValues([row]); }
function audit_(admin, action, license, owner) { table_('Audit', DITI.audit).sheet.appendRow([String(now_()), admin, action, license, owner]); }
function uuid_(value) { return /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value); }
function ownerRow_(table, owner) {
  var matches = table.rows.filter(function (r) { return String(r[3]) === owner; });
  if (matches.length > 1) fail_('DUPLICATE_ACCOUNT');
  return matches[0] || null;
}
function validKeyRow_(table, row) {
  if (!row || !uuid_(String(row[0])) || !/^DITI-[A-Za-z0-9_-]{32}$/.test(String(row[1]))) fail_('SHEET_CONFIG');
  if (table.rows.filter(function (r) { return r[0] === row[0] || r[1] === row[1]; }).length !== 1) fail_('DUPLICATE_KEY');
}
function json_(value) { return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON); }
function rate_(identity, limit) {
  var cache = CacheService.getScriptCache();
  var key = 'r:' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, identity + ':' + Math.floor(now_() / 60)));
  var count = Number(cache.get(key) || 0);
  if (count >= limit) fail_('RATE_LIMIT');
  cache.put(key, String(count + 1), 90);
}
function doGet() { return json_({ ok: true, service: 'DitiMuse license bot', version: 1 }); }

function doPost(e) {
  try {
    var text = e && e.postData && e.postData.contents;
    if (typeof text !== 'string' || text.length > 65536) fail_('INVALID_INPUT');
    var body = JSON.parse(text);
    if (e.parameter && Object.prototype.hasOwnProperty.call(e.parameter, 'hook')) {
      var expected = properties_().getProperty('TELEGRAM_WEBHOOK_SECRET');
      if (!expected || e.parameter.hook !== expected) fail_('REFUSED');
      withLock_(function () { persistTelegramUpdate_(body); SpreadsheetApp.flush(); });
      retryTelegramUpdates();
      flushOutbox_();
      // ContentService redirects to googleusercontent; Telegram requires a direct
      // successful HTTP response. Keep JSON ContentService for desktop API only.
      return HtmlService.createHtmlOutput(JSON.stringify({ ok: true }));
    }
    if (body.action !== 'activate' || text.length > 8192) fail_('INVALID_INPUT');
    return json_({ ok: true, license: withLock_(function () { return activate_(body); }) });
  } catch (error) {
    // Do not reflect error strings, Google IDs, tokens, keys, URLs or payloads.
    var allowed = ['KEY_INVALID', 'KEY_REVOKED', 'DEVICE_LIMIT', 'LICENSE_EXPIRED', 'INVALID_INPUT',
      'NOT_CONFIGURED', 'SHEET_CONFIG', 'DUPLICATE_KEY', 'DUPLICATE_ACCOUNT', 'BUSY', 'REFUSED', 'RATE_LIMIT'];
    var code = error && allowed.indexOf(error.ditiCode) >= 0 ? error.ditiCode : 'SERVICE_ERROR';
    return json_({ ok: false, code: code });
  }
}

function activate_(request) {
  if (typeof request.key !== 'string' || typeof request.deviceId !== 'string' || typeof request.nonce !== 'string' ||
      Object.keys(request).some(function (k) { return ['action', 'key', 'deviceId', 'nonce'].indexOf(k) < 0; }) ||
      !/^DITI-[A-Za-z0-9_-]{32}$/.test(request.key) || !/^[a-f0-9]{32}$/.test(request.deviceId) ||
      !/^[a-f0-9]{48}$/.test(request.nonce)) fail_('INVALID_INPUT');
  rate_('activate:' + request.deviceId, 20);
  var privateKey = properties_().getProperty('LICENSE_PRIVATE_KEY');
  if (!privateKey || privateKey.indexOf('BEGIN PRIVATE KEY') < 0) fail_('NOT_CONFIGURED');
  var table = table_('Keys', DITI.keys);
  var matches = table.rows.filter(function (r) { return r[1] === request.key; });
  if (!matches.length) fail_('KEY_INVALID');
  if (matches.length !== 1) fail_('DUPLICATE_KEY');
  var row = matches[0]; validKeyRow_(table, row);
  // An unused inventory key is not a license. Only an administrator's proof approval activates it.
  if (row[2] !== 'active' || !/^\d{1,16}$/.test(String(row[3]))) fail_('KEY_REVOKED');
  ownerRow_(table, String(row[3]));
  if (row[4] && row[4] !== request.deviceId) fail_('DEVICE_LIMIT');
  var time = now_();
  var claims = { v: 1, aud: 'ditimuse-desktop', iss: 'ditimuse-license', kid: 'ditimuse-1',
    licenseId: row[0], deviceId: request.deviceId, issuedAt: time, expiresAt: time + 86400,
    licenseExpiresAt: null, nonce: request.nonce };
  var serialized = JSON.stringify(claims);
  var signature = Utilities.computeRsaSha256Signature(serialized, privateKey.replace(/\\n/g, '\n'));
  // Persist binding before returning. A lost HTTP reply retries the same binding, not another key.
  row[4] = request.deviceId; row[6] = String(time);
  writeRow_(table, table.rows.indexOf(row), row); SpreadsheetApp.flush();
  return { payload: Utilities.base64EncodeWebSafe(serialized, Utilities.Charset.UTF_8).replace(/=+$/, ''),
    signature: Utilities.base64EncodeWebSafe(signature).replace(/=+$/, '') };
}

function enqueue_(event, chat, method, body, licenseId) {
  var table = table_('Outbox', DITI.outbox);
  var identity = event + ':' + chat + ':' + method;
  var id = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, identity)).replace(/=+$/, '');
  if (table.rows.some(function (r) { return r[0] === id; })) return;
  table.sheet.appendRow([id, chat, method, JSON.stringify({ body: body, licenseId: licenseId || '' }), 'pending', '0', '0', String(now_()), '0']);
}
function message_(event, chat, text, extra) {
  enqueue_(event, chat, 'sendMessage', Object.assign({ chat_id: chat, text: text }, extra || {}));
}
function sendKey_(event, owner, row) {
  if (String(row[3]) !== owner || row[2] !== 'active') fail_('KEY_REVOKED');
  enqueue_(event, owner, 'sendMessage', { chat_id: owner,
    text: 'Key DitiMuse của bạn:\n' + row[1] + '\n\nMã bản quyền: ' + row[0] +
      '\nKey vĩnh viễn, một bản cài/máy, có thể thu hồi. Sao chép key vào màn hình kích hoạt. Không chia sẻ key.\nDùng /key để nhận lại đúng key này.' }, row[0]);
}
function instructions_(event, owner) {
  message_(event, owner, 'Nhận key DitiMuse miễn phí:\n1. Theo dõi fanpage bên dưới.\n2. Gửi ảnh chụp rõ trạng thái Đang theo dõi vào chat riêng này.\n3. Chờ quản trị viên duyệt, bot sẽ trả key.\n\nMỗi tài khoản Telegram chỉ được cấp một key. Bot không tự xác minh lượt theo dõi Facebook. Không gửi mật khẩu, cookie hoặc tài khoản Muse.\n/key: nhận lại key; /status: trạng thái; /whoami: Telegram ID.',
    { reply_markup: { inline_keyboard: [[{ text: 'Mở fanpage DitiComs', url: DITI.page }]] } });
}
function requestFor_(owner, device) {
  var table = table_('Requests', DITI.requests);
  var row = table.rows.filter(function (r) { return String(r[1]) === owner && r[4] === 'pending'; }).pop();
  if (row) {
    if (device && !row[2]) { row[2] = device; writeRow_(table, table.rows.indexOf(row), row); }
    return { table: table, row: row, index: table.rows.indexOf(row) };
  }
  row = [Utilities.getUuid(), owner, device || '', '', 'pending', String(now_()), '', '', ''];
  table.sheet.appendRow(row);
  return { table: table, row: row, index: table.rows.length };
}
function approve_(id, admin, event) {
  var requests = table_('Requests', DITI.requests);
  var row = requests.rows.filter(function (r) { return r[0] === id; })[0];
  if (!row || row[4] === 'denied' || (!row[3] && row[4] !== 'approved')) fail_('REQUEST_NOT_READY');
  var owner = String(row[1]), keys = table_('Keys', DITI.keys), assigned = ownerRow_(keys, owner);
  var history = requests.rows.filter(function (r) { return String(r[1]) === owner && r[4] === 'approved' && r[6]; });
  if (history.length && (!assigned || history.some(function (r) { return r[6] !== assigned[0]; }))) fail_('OWNER_HISTORY_NEEDS_REPAIR');
  // Ownership is permanent, even after revocation. Never give the same Telegram account a second key.
  if (assigned && assigned[2] !== 'active') fail_('KEY_REVOKED');
  if (row[4] === 'approved' && (!assigned || row[6] !== assigned[0])) fail_('REQUEST_ALREADY_REVIEWED');
  if (!assigned) {
    assigned = keys.rows.filter(function (r) { return r[2] === 'available' && !r[3] && !r[4]; })[0];
    if (!assigned) fail_('KEY_STOCK_EMPTY');
    validKeyRow_(keys, assigned);
    assigned[2] = 'active'; assigned[3] = owner; assigned[4] = row[2] || '';
    assigned[5] = String(now_()); assigned[7] = admin; assigned[8] = 'facebook-proof-reviewed';
    writeRow_(keys, keys.rows.indexOf(assigned), assigned); SpreadsheetApp.flush();
  } else validKeyRow_(keys, assigned);
  row[4] = 'approved'; row[6] = assigned[0]; row[7] = admin; row[3] = '';
  writeRow_(requests, requests.rows.indexOf(row), row); SpreadsheetApp.flush();
  audit_(admin, 'approve-facebook-proof', assigned[0], owner);
  sendKey_(event + ':owner', owner, assigned);
  message_(event + ':admin', admin, 'Đã duyệt. Mã bản quyền: ' + assigned[0] + '\nBot chỉ gửi key trong chat riêng của đúng người được cấp.');
}
function deny_(id, admin, event) {
  var table = table_('Requests', DITI.requests), row = table.rows.filter(function (r) { return r[0] === id; })[0];
  if (!row || row[4] !== 'pending') fail_('REQUEST_NOT_READY');
  row[4] = 'denied'; row[7] = admin; row[3] = '';
  writeRow_(table, table.rows.indexOf(row), row);
  message_(event, String(row[1]), 'Minh chứng chưa được duyệt. Vui lòng gửi ảnh mới thể hiện rõ trạng thái Đang theo dõi fanpage.');
  message_(event, admin, 'Đã từ chối yêu cầu.');
}
function adminCommand_(command, id, owner, event, newDevice) {
  if (command === '/pending') {
    var rows = table_('Requests', DITI.requests).rows.filter(function (r) { return r[4] === 'pending'; }).slice(-25);
    message_(event, owner, rows.length ? rows.map(function (r) { return r[0] + ' · user ' + r[1] + ' · ' + (r[3] ? 'có ảnh' : 'chưa có ảnh'); }).join('\n') : 'Không có yêu cầu chờ duyệt.');
    return true;
  }
  if (['/approve', '/deny', '/revoke', '/resetdevice', '/restore'].indexOf(command) < 0) return false;
  if (!uuid_(id || '')) { message_(event, owner, 'Cần mã yêu cầu hoặc mã bản quyền UUID hợp lệ.'); return true; }
  try {
    if (command === '/approve') approve_(id, owner, event);
    else if (command === '/deny') deny_(id, owner, event);
    else {
      var table = table_('Keys', DITI.keys), row = table.rows.filter(function (r) { return r[0] === id; })[0];
      if (!row || !row[3]) fail_('KEY_INVALID');
      validKeyRow_(table, row);
      if (command === '/revoke') row[2] = 'revoked';
      if (command === '/restore') row[2] = 'active';
      if (command === '/resetdevice') {
        if (!/^[a-f0-9]{32}$/.test(newDevice || '')) {
          message_(event, owner, 'Cú pháp: /resetdevice <mã bản quyền> <mã bản cài mới 32 ký tự>. Không xóa gắn máy để máy cũ tự giành lại.'); return true;
        }
        row[4] = newDevice;
      }
      row[7] = owner; row[8] = command.slice(1);
      writeRow_(table, table.rows.indexOf(row), row);
      audit_(owner, command.slice(1), id, String(row[3]));
      message_(event, owner, 'Đã cập nhật cùng key, không cấp key thứ hai. App online kiểm tra lại định kỳ; xác nhận offline cũ hết hạn tối đa sau 24 giờ.');
    }
  } catch (error) {
    if (!error || !error.ditiCode) throw error;
    var stock = error && error.ditiCode === 'KEY_STOCK_EMPTY';
    message_(event, owner, stock ? 'Kho key đã hết. Thêm key vào sheet Keys rồi duyệt lại yêu cầu.' : 'Không thực hiện được. Kiểm tra mã, trạng thái hoặc key đã được cấp cho tài khoản này.');
  }
  return true;
}
function handleTelegram_(update) {
  if (!update || !Number.isSafeInteger(update.update_id) || update.update_id < 0) fail_('INVALID_INPUT');
  if (typeof routeProducts_ === 'function' && routeProducts_(update)) return;
  var event = 'tg:' + update.update_id, c = update.callback_query;
  if (c) {
    var actor = c.from && String(c.from.id);
    if (!c.message || c.message.chat.type !== 'private' || String(c.message.chat.id) !== actor || admins_().indexOf(actor) < 0) return;
    var match = /^(approve|deny):([a-f0-9-]{36})$/.exec(c.data || '');
    if (!match) return;
    adminCommand_('/' + match[1], match[2], actor, event);
    if (typeof c.id === 'string' && c.id.length < 200) enqueue_(event + ':ack', actor, 'answerCallbackQuery', { callback_query_id: c.id, text: 'Đã xử lý yêu cầu.' });
    return;
  }
  var m = update.message;
  if (!m || !m.from || m.from.is_bot || !m.chat || m.chat.type !== 'private' || m.chat.id !== m.from.id ||
      !Number.isSafeInteger(m.from.id) || m.from.id <= 0) return;
  var owner = String(m.from.id), text = typeof m.text === 'string' ? m.text.trim().slice(0, 4096) : '';
  if (text === '/whoami') { message_(event, owner, 'Telegram ID của bạn: ' + owner); return; }
  var parts = text.split(/\s+/);
  if (admins_().indexOf(owner) >= 0 && adminCommand_(parts[0], parts[1], owner, event, parts[2])) return;
  var keys = table_('Keys', DITI.keys), owned = ownerRow_(keys, owner);
  if (owned) {
    if (owned[2] !== 'active') message_(event, owner, 'Tài khoản này đã được cấp một key nhưng hiện bị thu hồi. Liên hệ quản trị viên; bot không cấp key khác.');
    else if (text === '/key' || parts[0] === '/start') sendKey_(event, owner, owned);
    else message_(event, owner, 'Bạn đã có key. Dùng /key để nhận lại đúng key đã cấp.');
    return;
  }
  if (table_('Requests', DITI.requests).rows.some(function (r) { return String(r[1]) === owner && r[4] === 'approved' && r[6]; })) {
    message_(event, owner, 'Tài khoản này đã nhận key trước đó nhưng bản ghi kho cần quản trị viên kiểm tra. Bot không cấp key thứ hai.'); return;
  }
  var device = /^\/start dm_([a-f0-9]{32})$/.exec(text);
  var request = requestFor_(owner, device ? device[1] : '');
  var photo = Array.isArray(m.photo) && m.photo.length ? m.photo[m.photo.length - 1].file_id : '';
  if (typeof photo === 'string' && photo.length > 0 && photo.length <= 512) {
    if (Number(request.row[8]) > update.update_id) return;
    request.row[3] = photo; request.row[8] = String(update.update_id);
    writeRow_(request.table, request.index, request.row);
    message_(event, owner, 'Đã nhận ảnh minh chứng. Chờ quản trị viên duyệt; bot không tự xác nhận theo dõi Facebook.');
    admins_().forEach(function (admin) {
      enqueue_(event, admin, 'sendPhoto', { chat_id: admin, photo: photo,
        caption: 'Yêu cầu ' + request.row[0] + '\nTelegram ID: ' + owner + '\nKiểm tra ảnh theo dõi fanpage trước khi duyệt.',
        reply_markup: { inline_keyboard: [[{ text: 'Duyệt cấp key', callback_data: 'approve:' + request.row[0] }, { text: 'Từ chối', callback_data: 'deny:' + request.row[0] }]] } });
    });
  } else if (text === '/status') message_(event, owner, request.row[3] ? 'Minh chứng đang chờ quản trị viên duyệt.' : 'Chưa có minh chứng. Gửi ảnh trạng thái Đang theo dõi fanpage.');
  else instructions_(event, owner);
}

function telegram_(method, body) {
  var token = properties_().getProperty('TELEGRAM_BOT_TOKEN');
  if (!/^\d{5,16}:[A-Za-z0-9_-]{25,100}$/.test(token || '')) return null;
  if (['getMe', 'getUpdates', 'getWebhookInfo', 'setWebhook', 'sendMessage', 'sendPhoto', 'answerCallbackQuery'].indexOf(method) < 0) return null;
  try {
    var response = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/' + method, {
      method: 'post', contentType: 'application/json', payload: JSON.stringify(body), muteHttpExceptions: true, followRedirects: false });
    var value = JSON.parse(response.getContentText());
    return response.getResponseCode() === 200 && value.ok === true ? value.result : null;
  } catch (_) { return null; }
}
function flushOutbox_() {
  for (var n = 0; n < 8; n++) {
    var job = withLock_(function () {
      var table = table_('Outbox', DITI.outbox), time = now_();
      var row = table.rows.filter(function (r) { return (r[4] === 'pending' && Number(r[6]) <= time) || (r[4] === 'sending' && Number(r[8]) + 90 < time); })[0];
      if (!row) return null;
      row[4] = 'sending'; row[8] = String(time); writeRow_(table, table.rows.indexOf(row), row);
      return { id: row[0], chat: String(row[1]), method: row[2], payload: JSON.parse(row[3]) };
    });
    if (!job) return;
    var send = true;
    if (job.payload.licenseId) {
      send = withLock_(function () {
        var row = table_('Keys', DITI.keys).rows.filter(function (r) { return r[0] === job.payload.licenseId; })[0];
        return !!row && row[2] === 'active' && String(row[3]) === job.chat;
      });
    }
    var delivered = !send || telegram_(job.method, job.payload.body) !== null;
    withLock_(function () {
      var table = table_('Outbox', DITI.outbox), row = table.rows.filter(function (r) { return r[0] === job.id; })[0];
      if (!row) return;
      row[4] = delivered ? 'done' : 'pending'; row[5] = String(Number(row[5]) + 1);
      row[6] = String(now_() + Math.min(3600, 30 * Math.pow(2, Math.min(6, Number(row[5])))));
      if (delivered) row[3] = '{}';
      writeRow_(table, table.rows.indexOf(row), row);
    });
    if (!delivered) return;
  }
}
function persistTelegramUpdate_(update) {
  if (!update || !Number.isSafeInteger(update.update_id) || update.update_id < 0) fail_('INVALID_INPUT');
  var table = table_('Telegram Inbox', DITI.inbox), id = String(update.update_id);
  if (table.rows.some(function (r) { return String(r[0]) === id; })) return;
  var c = update.callback_query, m = update.message, from = c ? c.from : m && m.from;
  var chat = c ? c.message && c.message.chat : m && m.chat;
  if (!from || from.is_bot || !Number.isSafeInteger(from.id) || from.id <= 0 || !chat || chat.type !== 'private' || chat.id !== from.id) return;
  rate_('tg:' + from.id, 20);
  var safe = { update_id: update.update_id };
  if (c) {
    if (typeof c.id !== 'string' || c.id.length > 200 || typeof c.data !== 'string' || c.data.length > 64) return;
    safe.callback_query = { id: c.id, from: { id: from.id }, message: { chat: { id: from.id, type: 'private' } }, data: c.data };
  } else {
    // Store commands/machine codes only, never arbitrary pasted passwords or account data.
    var text = typeof m.text === 'string' ? m.text.trim().slice(0, 4096) : '';
    if (!/^\/(?:start(?:@ditisupport_bot)?|products|key|status|whoami|pending|approve|deny|revoke|restore|resetdevice)(?:\s|$)/.test(text) &&
        !/^ZMES-(?:[A-Fa-f0-9]{8}-){7}[A-Fa-f0-9]{8}$/.test(text)) text = '';
    safe.message = { from: { id: from.id }, chat: { id: from.id, type: 'private' }, text: text };
    var photo = Array.isArray(m.photo) && m.photo.length ? m.photo[m.photo.length - 1].file_id : '';
    if (typeof photo === 'string' && photo.length > 0 && photo.length <= 512) safe.message.photo = [{ file_id: photo }];
  }
  table.sheet.appendRow([id, JSON.stringify(safe), 'pending', '0', '0', String(now_()), '0']);
}
function retryTelegramUpdates() {
  for (var n = 0; n < 5; n++) {
    var result;
    try {
      result = withLock_(function () {
        var table = table_('Telegram Inbox', DITI.inbox), time = now_();
        var row = table.rows.filter(function (r) { return r[2] === 'pending' && Number(r[4]) <= time || r[2] === 'processing' && Number(r[6]) + 120 < time; })[0];
        if (!row) return false;
        row[2] = 'processing'; row[6] = String(time); row[3] = String(Number(row[3]) + 1);
        writeRow_(table, table.rows.indexOf(row), row); SpreadsheetApp.flush();
        try {
          handleTelegram_(JSON.parse(row[1])); SpreadsheetApp.flush(); row[2] = 'done'; row[1] = '{}';
        } catch (_) {
          row[2] = 'pending'; row[4] = String(time + Math.min(3600, 30 * Math.pow(2, Math.min(6, Number(row[3])))));
        }
        writeRow_(table, table.rows.indexOf(row), row); SpreadsheetApp.flush(); return true;
      });
    } catch (_) { return; }
    if (!result) return;
  }
}
function retryDeliveries() {
  try { retryTelegramUpdates(); flushOutbox_(); }
  catch (_) { console.log('Bot retry deferred. No message content or credentials logged.'); }
}

function initializeWorkbook() {
  var props = properties_(), id = props.getProperty('SPREADSHEET_ID');
  var book = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.create('DitiMuse · Kho key riêng');
  if (!id) props.setProperty('SPREADSHEET_ID', book.getId());
  [['Keys', DITI.keys], ['Requests', DITI.requests], ['Outbox', DITI.outbox], ['Audit', DITI.audit], ['Telegram Inbox', DITI.inbox]].forEach(function (item) {
    var sheet = book.getSheetByName(item[0]);
    if (!sheet) sheet = book.insertSheet(item[0]);
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, item[1].length).setValues([item[1]]);
      sheet.getRange(1, 1, sheet.getMaxRows(), item[1].length).setNumberFormat('@'); sheet.setFrozenRows(1);
    } else if (item[1].some(function (v, i) { return sheet.getRange(1, i + 1).getValue() !== v; })) fail_('SHEET_CONFIG');
  });
  if (!props.getProperty('TELEGRAM_WEBHOOK_SECRET')) props.setProperty('TELEGRAM_WEBHOOK_SECRET', Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''));
  if (typeof initializeProductTables_ === 'function') initializeProductTables_(book);
  console.log('Workbook ready: ' + book.getUrl());
}
function findTelegramSenders() {
  var info = telegram_('getWebhookInfo', {});
  if (info && info.url) fail_('WEBHOOK_ALREADY_SET');
  var updates = telegram_('getUpdates', { limit: 30, allowed_updates: ['message'] });
  var ids = [];
  (updates || []).forEach(function (u) {
    var m = u.message;
    if (m && m.chat.type === 'private' && m.from.id === m.chat.id && ids.indexOf(String(m.from.id)) < 0) ids.push(String(m.from.id));
  });
  console.log('Recent private sender IDs (choose your own ID; no sender is made admin automatically): ' + ids.join(', '));
}
function registerWebhook() {
  var me = telegram_('getMe', {});
  if (!me || String(me.username).toLowerCase() !== DITI.bot) fail_('BOT_IDENTITY_CONFIG');
  if (!admins_().length || !properties_().getProperty('LICENSE_PRIVATE_KEY')) fail_('NOT_CONFIGURED');
  var url = properties_().getProperty('LICENSE_SERVICE_URL') || ScriptApp.getService().getUrl();
  if (!url || !new RegExp('^https://script[.]google[.]com/macros/s/[A-Za-z0-9_-]{20,}/exec$').test(url)) fail_('DEPLOY_WEB_APP_FIRST');
  var existing = telegram_('getWebhookInfo', {});
  var hook = url + '?hook=' + properties_().getProperty('TELEGRAM_WEBHOOK_SECRET');
  if (existing && existing.url && existing.url !== hook) fail_('EXISTING_WEBHOOK_NEEDS_OWNER_REVIEW');
  var result = telegram_('setWebhook', { url: hook, allowed_updates: ['message', 'callback_query'], max_connections: 1 });
  if (result !== true) fail_('WEBHOOK_FAILED');
  console.log('Webhook configured for @ditisupport_bot. Secret URL/token are not logged.');
}
function installRetryTrigger() {
  if (!ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'retryDeliveries'; }))
    ScriptApp.newTrigger('retryDeliveries').timeBased().everyMinutes(1).create();
}
