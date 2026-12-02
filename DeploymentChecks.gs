/* Owner-run diagnostics; never log inventory values, identities or secrets. */
function verifyPublisherConfiguration() {
  var keys = table_('Keys', DITI.keys).rows.filter(function (r) { return r.some(function (v) { return v !== ''; }); });
  keys.forEach(function (row) { validKeyRow_({ rows: keys }, row); });
  var signer = properties_().getProperty('LICENSE_PRIVATE_KEY');
  if (!signer) fail_('NOT_CONFIGURED');
  var challenge = 'DitiMuse publisher verification v1';
  var normalizedSigner = signer.split(String.fromCharCode(92) + 'n').join(String.fromCharCode(10));
  var signature = Utilities.base64EncodeWebSafe(Utilities.computeRsaSha256Signature(challenge, normalizedSigner)).replace(/=+$/, '');
  var me = telegram_('getMe', {});
  if (!me || String(me.username).toLowerCase() !== DITI.bot) fail_('BOT_IDENTITY_CONFIG');
  console.log(JSON.stringify({ inventoryRows: keys.length, available: keys.filter(function (r) { return r[2] === 'available'; }).length,
    uniqueAndValid: true, signerChallenge: challenge, signerSignature: signature, bot: me.username, adminCount: admins_().length,
    zmesSharedLock: typeof zmesAllocate_ === 'function' && String(zmesAllocate_).indexOf('getScriptLock') >= 0 }));
}
function inspectWebhookHealth() {
  var info = telegram_('getWebhookInfo', {});
  if (!info) fail_('NOT_CONFIGURED');
  console.log(JSON.stringify({ registered: !!info.url, pendingUpdates: info.pending_update_count || 0,
    lastErrorAt: info.last_error_date || null, hasLastError: !!info.last_error_message,
    lastErrorClass: /302/.test(info.last_error_message || '') ? 'HTTP_302' : /403/.test(info.last_error_message || '') ? 'HTTP_403' : info.last_error_message ? 'OTHER' : null,
    retryTriggers: ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === 'retryDeliveries'; }).length }));
}
