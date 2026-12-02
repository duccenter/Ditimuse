/* Product routing. Deploy beside Code.gs in the existing ZMes bound project.
 * No real keys here. Original ZMes signer must use Script Properties.
 * Manual ZMes allocation and Telegram allocation MUST share the script lock. */
var PRODUCTS = {
  sessions: ['telegram_id', 'product', 'device_id', 'last_update_id'],
  requests: ['request_id', 'telegram_id', 'device_id', 'proof_file_id', 'state', 'created_at', 'license_id', 'reviewed_by', 'proof_update_id'],
  zkeys: ['license_id', 'key', 'state', 'telegram_id', 'machine_code', 'issued_at', 'last_verified_at', 'admin_id', 'stock_id']
};
function initializeProductTables_(book) {
  [['Product Sessions', PRODUCTS.sessions], ['ZMes Requests', PRODUCTS.requests], ['ZMes Telegram Keys', PRODUCTS.zkeys]].forEach(function (item) {
    var sheet = book.getSheetByName(item[0]) || book.insertSheet(item[0]);
    if (!sheet.getLastRow()) {
      sheet.getRange(1, 1, 1, item[1].length).setValues([item[1]]);
      sheet.getRange(1, 1, sheet.getMaxRows(), item[1].length).setNumberFormat('@'); sheet.setFrozenRows(1);
    } else if (item[1].some(function (v, i) { return sheet.getRange(1, i + 1).getValue() !== v; })) fail_('SHEET_CONFIG');
  });
}
function initializeSharedWorkbook() {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  if (!book || !book.getSheetByName('Kho mã') || !book.getSheetByName('Lịch sử cấp')) fail_('ZMES_WORKBOOK_REQUIRED');
  var prior = properties_().getProperty('SPREADSHEET_ID');
  if (prior && prior !== book.getId()) fail_('EXISTING_WORKBOOK_NEEDS_OWNER_REVIEW');
  properties_().setProperty('SPREADSHEET_ID', book.getId());
  initializeWorkbook();
}
function migrateZmesSigner() {
  // Owner-run, in the original bound project only. Keep the signing identity unchanged.
  if (typeof ZMES_SIGNING_KEY === 'undefined' || !ZMES_SIGNING_KEY || String(ZMES_SIGNING_KEY).indexOf('BEGIN PRIVATE KEY') < 0) fail_('ZMES_NOT_CONFIGURED');
  var original = String(ZMES_SIGNING_KEY), prior = properties_().getProperty('ZMES_SIGNING_KEY');
  if (prior && prior !== original) fail_('ZMES_AUTHORITY_MISMATCH');
  var docs = PropertiesService.getDocumentProperties();
  var authority = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, original, Utilities.Charset.UTF_8));
  if (!docs || docs.getProperty('ZMES_AUTHORITY') !== authority) fail_('ZMES_AUTHORITY_MISMATCH');
  properties_().setProperty('ZMES_SIGNING_KEY', original);
  console.log('ZMes signer copied to Script Properties with the same authority. No credentials logged.');
}
function productSession_(owner) {
  var table = table_('Product Sessions', PRODUCTS.sessions);
  var rows = table.rows.filter(function (r) { return String(r[0]) === owner; });
  if (rows.length > 1) fail_('DUPLICATE_ACCOUNT');
  return { table: table, row: rows[0] || null };
}
function selectProduct_(owner, product, update, device) {
  var session = productSession_(owner);
  if (session.row && Number(session.row[3]) > update) return false;
  var row = [owner, product, device || (session.row && session.row[2]) || '', String(update)];
  if (session.row) writeRow_(session.table, session.table.rows.indexOf(session.row), row);
  else session.table.sheet.appendRow(row);
  return true;
}
function productMenu_(event, owner) {
  message_(event, owner, 'Bạn muốn xin key cho sản phẩm nào?\nMỗi tài khoản Telegram được giữ một key riêng cho mỗi sản phẩm.',
    { reply_markup: { inline_keyboard: [[{ text: 'DitiMuse · Ảnh / Video / Phim', callback_data: 'product:ditimuse' }],
      [{ text: 'ZMes · Key offline', callback_data: 'product:zmes' }]] } });
}
function zmesOwner_(owner) {
  var table = table_('ZMes Telegram Keys', PRODUCTS.zkeys), rows = table.rows.filter(function (r) { return String(r[3]) === owner; });
  if (rows.length > 1) fail_('DUPLICATE_ACCOUNT');
  return { table: table, row: rows[0] || null };
}
function zmesRequest_(owner, machine) {
  var table = table_('ZMes Requests', PRODUCTS.requests);
  var rows = table.rows.filter(function (r) { return String(r[1]) === owner && r[4] === 'pending'; });
  if (rows.length > 1) fail_('DUPLICATE_ACCOUNT');
  var row = rows[0];
  if (!row) { row = [Utilities.getUuid(), owner, machine || '', '', 'pending', String(now_()), '', '', '']; table.sheet.appendRow(row); }
  else if (machine && row[2] !== machine) {
    // Changing machine invalidates the previous proof/review; do not approve a stale button.
    row[4] = 'superseded'; writeRow_(table, table.rows.indexOf(row), row);
    row = [Utilities.getUuid(), owner, machine, '', 'pending', String(now_()), '', '', '']; table.sheet.appendRow(row);
  }
  return row;
}
function zmesKeyMessage_(event, owner, row) {
  if (!row || String(row[3]) !== owner || row[2] !== 'active') fail_('KEY_REVOKED');
  // ZMes offline keys cannot be revoked by the online DitiMuse activation endpoint.
  enqueue_(event, owner, 'sendMessage', { chat_id: owner, text: 'Key ZMes offline của bạn:\n' + row[1] +
    '\n\nGắn với mã máy đã gửi. /key trả lại cùng key; /start chọn sản phẩm khác.' });
}
function zmesHelp_(event, owner) {
  var owned = zmesOwner_(owner).row;
  if (owned && owned[2] === 'active') { zmesKeyMessage_(event, owner, owned); return; }
  message_(event, owner, 'ZMes · Nhận key offline\n1. Mở ZMes và sao chép mã máy ZMES-… vào chat này.\n2. Theo dõi fanpage, gửi ảnh minh chứng.\n3. Chờ quản trị viên duyệt.\nKhông gửi mật khẩu hoặc cookie.',
    { reply_markup: { inline_keyboard: [[{ text: 'Mở fanpage DitiComs', url: DITI.page }], [{ text: 'Chọn sản phẩm khác', callback_data: 'products' }]] } });
}
function zmesBotIssue_(request, admin) {
  var owner = String(request[1]), machine = String(request[2]);
  if (!/^ZMES-(?:[A-F0-9]{8}-){7}[A-F0-9]{8}$/.test(machine) || !request[3]) fail_('REQUEST_NOT_READY');
  if (typeof ZMES_POOL === 'undefined' || ZMES_POOL.length !== 1000) fail_('ZMES_NOT_CONFIGURED');
  if (typeof zmesAllocate_ !== 'function' || String(zmesAllocate_).indexOf('getScriptLock') < 0) fail_('ZMES_SHARED_LOCK_REQUIRED');
  var signer = properties_().getProperty('ZMES_SIGNING_KEY');
  if (!signer || signer.indexOf('BEGIN PRIVATE KEY') < 0) fail_('ZMES_NOT_CONFIGURED');
  var docs = PropertiesService.getDocumentProperties();
  if (!docs) fail_('ZMES_BOUND_PROJECT_REQUIRED');
  var authority = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, signer, Utilities.Charset.UTF_8));
  if (docs.getProperty('ZMES_AUTHORITY') !== authority) fail_('ZMES_AUTHORITY_MISMATCH');
  var owned = zmesOwner_(owner), stock = workbook_().getSheetByName('Kho mã'), log = workbook_().getSheetByName('Lịch sử cấp');
  if (!stock || !log) fail_('SHEET_CONFIG');
  var all = stock.getDataRange().getValues(), headers = ['STT', 'Mã quản lý', 'Trạng thái', 'Tên khách hàng', 'SĐT / Email', 'Mã máy', 'Thời gian cấp', 'Người cấp', 'ID bản quyền', 'Key kích hoạt offline'];
  if (headers.some(function (v, i) { return all[0][i] !== v; }) || all.length !== 1001) fail_('SHEET_CONFIG');
  var slots = all.slice(1), seen = {};
  slots.forEach(function (r) {
    var n = Number(r[0]);
    if (!Number.isInteger(n) || n < 1 || n > 1000 || seen[n] || r[1] !== ZMES_POOL[n - 1]) fail_('SHEET_CONFIG');
    seen[n] = true;
  });
  var reservationName = 'ZMES_TELEGRAM_' + owner, saved = docs.getProperty(reservationName), reservation = saved ? JSON.parse(saved) : null;
  if (owned.row && owned.row[2] === 'active') return owned.row;
  var history = table_('ZMes Requests', PRODUCTS.requests).rows.filter(function (r) { return String(r[1]) === owner && r[4] === 'approved' && r[6]; });
  if (history.length && !owned.row) fail_('OWNER_HISTORY_NEEDS_REPAIR');
  if (!reservation) {
    if (owned.row) fail_('OWNER_HISTORY_NEEDS_REPAIR');
    var free = slots.filter(function (r) { return r[2] === 'CHUA_CAP' && !r[5] && !r[6] && !r[8] && !r[9] && !docs.getProperty('ZMES_ISSUED_' + r[0]); })
      .sort(function (a, b) { return Number(a[0]) - Number(b[0]); })[0];
    if (!free) fail_('KEY_STOCK_EMPTY');
    reservation = { slot: Number(free[0]), licenseId: 'sheet-' + Utilities.getUuid(), machine: machine, issuedAt: new Date().toISOString(), owner: owner };
    // Persist owner reservation BEFORE touching the slot. Recovery never picks another slot.
    docs.setProperty(reservationName, JSON.stringify(reservation));
  }
  if (reservation.owner !== owner || reservation.machine !== machine) fail_('DEVICE_LIMIT');
  var slot = slots.filter(function (r) { return Number(r[0]) === reservation.slot; })[0];
  if (!slot) fail_('SHEET_CONFIG');
  var reserved = docs.getProperty('ZMES_ISSUED_' + reservation.slot);
  if ((reserved && reserved !== reservation.licenseId) || (slot[8] && slot[8] !== reservation.licenseId) ||
      (slot[2] !== 'CHUA_CAP' && slot[8] !== reservation.licenseId)) fail_('SHEET_CONFIG');
  docs.setProperty('ZMES_ISSUED_' + reservation.slot, reservation.licenseId);
  var customer = 'Telegram ' + owner, contact = 'Telegram ID ' + owner;
  var payload = JSON.stringify({ format: 1, product: 'ZMes', licenseId: reservation.licenseId, machineCode: machine, customer: customer, issuedAt: reservation.issuedAt });
  var key = 'ZMES2.' + Utilities.base64EncodeWebSafe(Utilities.newBlob(payload).getBytes()).replace(/=+$/, '') + '.' +
    Utilities.base64EncodeWebSafe(Utilities.computeRsaSha256Signature(payload, signer, Utilities.Charset.UTF_8)).replace(/=+$/, '');
  var row = [reservation.licenseId, key, 'reserved', owner, machine, reservation.issuedAt, '', admin, String(reservation.slot)];
  if (owned.row) {
    if (owned.row[0] !== row[0] || owned.row[4] !== machine || owned.row[1] !== key) fail_('OWNER_HISTORY_NEEDS_REPAIR');
    writeRow_(owned.table, owned.table.rows.indexOf(owned.row), row);
  } else owned.table.sheet.appendRow(row);
  SpreadsheetApp.flush();
  stock.getRange(slots.indexOf(slot) + 2, 1, 1, 10).setValues([[reservation.slot, slot[1], 'DA_CAP', customer, contact, machine, new Date(reservation.issuedAt), 'Telegram admin ' + admin, reservation.licenseId, key]]);
  SpreadsheetApp.flush();
  if (!log.getDataRange().getValues().some(function (r) { return r[6] === reservation.licenseId; }))
    log.appendRow([reservation.slot, new Date(reservation.issuedAt), customer, contact, machine, 'Telegram admin ' + admin, reservation.licenseId]);
  row[2] = 'active';
  owned = zmesOwner_(owner); writeRow_(owned.table, owned.table.rows.indexOf(owned.row), row); SpreadsheetApp.flush();
  return row;
}
function zmesReview_(command, id, admin, event) {
  var table = table_('ZMes Requests', PRODUCTS.requests), request = table.rows.filter(function (r) { return r[0] === id; })[0];
  if (!request) return false;
  try {
    if (command === '/deny') {
      if (request[4] !== 'pending') fail_('REQUEST_NOT_READY');
      request[4] = 'denied'; request[3] = ''; request[7] = admin; writeRow_(table, table.rows.indexOf(request), request);
      message_(event + ':owner', String(request[1]), 'ZMes · Minh chứng chưa được duyệt. Gửi ảnh minh chứng mới.');
    } else {
      if (request[4] !== 'pending' && request[4] !== 'approved') fail_('REQUEST_NOT_READY');
      var owned = zmesOwner_(String(request[1])).row;
      if (request[4] === 'approved' && (!owned || owned[0] !== request[6] || owned[2] !== 'active')) fail_('OWNER_HISTORY_NEEDS_REPAIR');
      var row = request[4] === 'approved' ? owned : zmesBotIssue_(request, admin);
      request[4] = 'approved'; request[6] = row[0]; request[7] = admin; request[3] = '';
      writeRow_(table, table.rows.indexOf(request), request); SpreadsheetApp.flush();
      zmesKeyMessage_(event + ':owner', String(request[1]), row);
    }
    message_(event + ':admin', admin, 'ZMes · Đã xử lý yêu cầu ' + id + '.');
  } catch (error) {
    if (!error || !error.ditiCode) throw error;
    message_(event + ':admin', admin, 'ZMes · Chưa cấp được key. Kiểm tra mã máy, minh chứng, cấu hình signer và kho mã. Không cấp key khác khi yêu cầu đã có đặt chỗ.');
  }
  return true;
}
function routeProducts_(update) {
  var c = update.callback_query, m = update.message, event = 'tg:' + update.update_id;
  var actor = c ? c.from : m && m.from, chat = c ? c.message && c.message.chat : m && m.chat;
  if (!actor || actor.is_bot || !Number.isSafeInteger(actor.id) || actor.id <= 0 || !chat || chat.type !== 'private' || chat.id !== actor.id) return true;
  var owner = String(actor.id), text = m && typeof m.text === 'string' ? m.text.trim() : '', session = productSession_(owner);
  if (c) {
    var choice = /^product:(ditimuse|zmes)$/.exec(c.data || '');
    if (choice || c.data === 'products') {
      if (selectProduct_(owner, choice ? choice[1] : 'menu', update.update_id)) {
        if (!choice) productMenu_(event, owner);
        else if (choice[1] === 'zmes') zmesHelp_(event, owner);
        else {
          var selected = productSession_(owner).row;
          requestFor_(owner, selected[2] || '');
          var owned = ownerRow_(table_('Keys', DITI.keys), owner);
          if (owned && owned[2] === 'active') sendKey_(event, owner, owned); else instructions_(event, owner);
        }
      }
      enqueue_(event + ':ack', owner, 'answerCallbackQuery', { callback_query_id: c.id, text: 'Đã chọn sản phẩm.' }); return true;
    }
    var review = /^(zapprove|zdeny):([a-f0-9-]{36})$/.exec(c.data || '');
    if (review) {
      if (admins_().indexOf(owner) >= 0) {
        zmesReview_(review[1] === 'zapprove' ? '/approve' : '/deny', review[2], owner, event);
        enqueue_(event + ':ack', owner, 'answerCallbackQuery', { callback_query_id: c.id, text: 'Đã xử lý yêu cầu.' });
      }
      return true;
    }
    return false;
  }
  var start = /^\/start(?:@ditisupport_bot)?(?:\s+dm_([a-f0-9]{32}))?$/.exec(text);
  if (start || text === '/products') {
    if (selectProduct_(owner, start && start[1] ? 'ditimuse' : 'menu', update.update_id, start && start[1] || '')) {
      if (start && start[1]) requestFor_(owner, start[1]);
      productMenu_(event, owner);
    }
    return true;
  }
  var parts = text.split(/\s+/);
  if (text === '/whoami') return false;
  if (admins_().indexOf(owner) >= 0) {
    if ((parts[0] === '/approve' || parts[0] === '/deny') && zmesReview_(parts[0], parts[1], owner, event)) return true;
    if (text === '/pending') {
      var pending = table_('ZMes Requests', PRODUCTS.requests).rows.filter(function (r) { return r[4] === 'pending'; }).slice(-25);
      message_(event + ':zmes', owner, pending.length ? 'ZMes · Chờ duyệt:\n' + pending.map(function (r) { return r[0] + ' · ' + (r[2] ? 'có mã máy' : 'thiếu mã máy') + ' · ' + (r[3] ? 'có ảnh' : 'thiếu ảnh'); }).join('\n') : 'ZMes · Không có yêu cầu chờ duyệt.');
      return false;
    }
    if (['/revoke', '/restore', '/resetdevice'].indexOf(parts[0]) >= 0) return false;
  }
  // Old DitiMuse requests without a session retain their historical route. Once a user
  // opens the product menu, attachments cannot silently consume a different product.
  if (session.row && Number(session.row[3]) > update.update_id) return true;
  if (!session.row || session.row[1] === 'ditimuse') return false;
  if (session.row[1] !== 'zmes') { productMenu_(event, owner); return true; }
  var owned = zmesOwner_(owner).row;
  if (owned) {
    if (owned[2] === 'active') zmesKeyMessage_(event, owner, owned);
    else message_(event, owner, 'ZMes · Yêu cầu đã được đặt chỗ, đang chờ quản trị viên khôi phục cùng key.');
    return true;
  }
  var machine = text.toUpperCase();
  if (!/^ZMES-(?:[A-F0-9]{8}-){7}[A-F0-9]{8}$/.test(machine)) machine = '';
  var request = zmesRequest_(owner, machine);
  if (machine) { message_(event, owner, 'ZMes · Đã nhận mã máy. Gửi ảnh minh chứng theo dõi fanpage để quản trị viên duyệt.'); return true; }
  var photo = Array.isArray(m.photo) && m.photo.length ? m.photo[m.photo.length - 1].file_id : '';
  if (typeof photo === 'string' && photo.length > 0 && photo.length <= 512) {
    if (!request[2]) { message_(event, owner, 'ZMes · Gửi mã máy trước, sau đó gửi lại ảnh minh chứng.'); return true; }
    if (Number(request[8]) > update.update_id) return true;
    request[3] = photo; request[8] = String(update.update_id);
    var requests = table_('ZMes Requests', PRODUCTS.requests);
    writeRow_(requests, requests.rows.findIndex(function (r) { return r[0] === request[0]; }), request);
    message_(event, owner, 'ZMes · Đã nhận minh chứng. Chờ quản trị viên duyệt.');
    admins_().forEach(function (admin) { enqueue_(event, admin, 'sendPhoto', { chat_id: admin, photo: photo,
      caption: 'ZMes · Yêu cầu ' + request[0] + '\nTelegram ID: ' + owner + '\nMã máy: ' + request[2] + '\nKiểm tra ảnh theo dõi fanpage trước khi duyệt.',
      reply_markup: { inline_keyboard: [[{ text: 'Duyệt key ZMes', callback_data: 'zapprove:' + request[0] }, { text: 'Từ chối', callback_data: 'zdeny:' + request[0] }]] } }); });
  } else if (text === '/status') message_(event, owner, 'ZMes · ' + (request[3] ? 'Đang chờ duyệt minh chứng.' : request[2] ? 'Đã nhận mã máy, chưa có minh chứng.' : 'Chưa nhận mã máy.'));
  else zmesHelp_(event, owner);
  return true;
}
