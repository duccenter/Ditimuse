# DitiMuse 2.0.1 · Preview cài đặt

DitiMuse do **Diticoms** phát triển, quà tặng miễn phí, không mua bán.

## Tải và chạy

- **DitiMuse-Setup-2.0.1.exe**: bộ cài có chọn thư mục, lối tắt và trình gỡ cài đặt.
- **DitiMuse-Portable-2.0.1.exe**: chạy trực tiếp trong thư mục có quyền ghi; dành tối thiểu 2 GB trống.
- Windows 10/11 x64. Bộ cài/giao diện có font tiếng Việt cục bộ. Gỡ cài đặt giữ dữ liệu dự án.

## Key và giới hạn kiểm chứng

Ứng dụng yêu cầu key. Mở https://t.me/ditisupport_bot → chọn DitiMuse → gửi minh chứng theo dõi https://www.facebook.com/diticomsvnam → chờ quản trị viên duyệt → nhập key. Mỗi Telegram ID giữ một key DitiMuse, một máy; key không có ngày hết hạn cố định nhưng có thể bị thu hồi.

Đây là **bản Preview để cài thử theo yêu cầu ngày 02/12/2026**. Bot/menu/webhook, kho 1.000 key và HTTPS issuer đã được kiểm tra; cấp key/kích hoạt/thu hồi/đổi máy qua tài khoản thật **chưa nghiệm thu đầy đủ**. Các kiểm thử đó không được ghi là đã đạt. Bản ổn định chỉ công bố sau nghiệm thu.

Setup/Portable có khóa đã qua kiểm tra gói, mở EXE, cài/gỡ và kiểm chặn IPC khi chưa kích hoạt; không tạo tác vụ Muse thật. Chứng thư ký mã chưa có, nên Windows có thể hiện Unknown publisher.

## Cập nhật

Cài đặt → Cập nhật phần mềm. Kiểm phiên bản/tải/cài do người dùng bấm; giữ backup Portable và chặn cài khi tác vụ chưa kết thúc. Preview này không đưa vào kênh cập nhật ổn định tự động. Cần tải/cài thủ công lần đầu từ GitHub.

Phần mềm miễn phí không bao gồm tài khoản hoặc quota AI. Xem LICENSE-DitiMuse.txt, QUYEN-RIENG-TU.txt, THIRD_PARTY_NOTICES.md và THIRD_PARTY_SOURCES.md.

---

# Mã nguồn bot quản lý key

Kho này chứa mã Apps Script bot. DitiMuse Desktop tải ở mục Releases. Không lưu kho key, private signer hoặc Bot Token vào GitHub.

# Bot cấp key DitiMuse · Google Sheets

Bot: **@ditisupport_bot**. Fanpage: **https://www.facebook.com/diticomsvnam**.

GitHub lưu mã `Code.gs` và `appsscript.json`; Google Apps Script chạy webhook/API; Google Sheets riêng giữ kho key. Không cần VPS cho mô hình này. GitHub Pages hoặc repo GitHub không tự chạy bot liên tục.

## Bot chung ZMes và DitiMuse

Yêu cầu hiện hành: `/start` hiện hai nút **DitiMuse · Ảnh / Video / Phim** và **ZMes · Key offline**. Một Telegram ID giữ một key **cho mỗi sản phẩm**; `/key` dùng sản phẩm đang chọn, `/start` hoặc `/products` mở lại menu. Ảnh minh chứng vẫn do quản trị viên duyệt. Không dùng key DitiMuse để mở ZMes hoặc ngược lại.

`Products.gs` phân tuyến sản phẩm và nối với kho ZMes đang có. Nạp `Code.gs` (có thể đặt tên `LicenseBot.gs`) và `Products.gs` vào **dự án Apps Script gắn với bảng ZMes hiện tại**, giữ nguyên script ZMes cũ. Chạy `initializeSharedWorkbook` sau khi được cấp quyền; thêm các tab `Keys`, `Requests`, `Outbox`, `Audit`, `Telegram Inbox`, `Product Sessions`, `ZMes Requests`, `ZMes Telegram Keys`. Không đổi cấu trúc `Kho mã`, `Cấp mã`, `Lịch sử cấp` hoặc pool ZMes.

Trước khi bật cấp key ZMes qua bot:

1. Chủ tài khoản duyệt phạm vi quyền trong `appsscript.shared.example.json`. Scope Sheets rộng trong tài khoản; `script.container.ui` và email giữ các hộp thoại/lịch sử người cấp của luồng thủ công. Không tự cấp quyền hoặc vượt cảnh báo Google.
2. Trong dự án bound gốc, chạy `migrateZmesSigner` để sao chép đúng khóa hiện có vào Script Properties `ZMES_SIGNING_KEY`. Hàm đối chiếu authority và từ chối xoay khóa. Sau khi kiểm tra thành công, thay khai báo hardcode cũ bằng `const ZMES_SIGNING_KEY = PropertiesService.getScriptProperties().getProperty('ZMES_SIGNING_KEY');`. Không đưa file script gốc chứa khóa/pool riêng lên GitHub.
3. Đổi các `LockService.getDocumentLock()` trong các hàm ZMes cũ sang `LockService.getScriptLock()` để luồng thủ công và bot dùng cùng khóa cấp phát. Bot từ chối cấp nếu allocator cũ chưa dùng script lock. Giữ `DocumentProperties` và các dấu `ZMES_ISSUED_*` cũ; không reset kho.
4. Cấu hình token/admin và signer DitiMuse, nhập đúng 1.000 key DitiMuse vào `Keys` theo báo cáo triển khai. ZMes dùng pool 1.000 mã đã có, không nhập CSV DitiMuse vào `Kho mã`.
5. Deploy **một** Web App và đăng ký **một** webhook cho bot; không deploy đồng thời dự án DitiMuse riêng cũ. Quyền public Web App cần duyệt ở bước triển khai; Sheet không công khai.

Với ZMes: người dùng chọn sản phẩm, dán mã máy `ZMES-…`, gửi ảnh minh chứng; admin duyệt, bot cấp chữ ký `ZMES2` theo đúng giao thức offline hiện hành và ghi chung `Kho mã`/`Lịch sử cấp`. Tên khách trong lượt Telegram là `Telegram <ID>`; không ép người dùng gửi email/số điện thoại. Đổi mã máy khi chưa duyệt tạo yêu cầu mới và vô hiệu nút duyệt cũ. Khi đã cấp, bot trả lại cùng key; key offline ZMes **không có thu hồi online hoặc chuyển máy qua endpoint DitiMuse**.

## Webhook không phụ thuộc máy tính

Telegram gọi HTTPS `/exec` do Google vận hành; Apps Script khởi chạy theo sự kiện rồi kết thúc. Không cần PC bật, không cần mở tab và không dùng tiến trình trên GitHub để giữ bot sống. `installRetryTrigger` tạo trigger khoảng mỗi phút; không cam kết chính xác từng phút.

`Telegram Inbox` lưu update hợp lệ trước xử lý, loại trùng theo `update_id`, lấy lại lease bị bỏ dở và thử lại lỗi tạm thời. Chỉ lưu lệnh/mã máy và tham chiếu minh chứng cần dùng, không lưu văn bản tùy ý đã dán. Sau xử lý xóa payload, giữ ID chống trùng. `Outbox` giữ việc gửi khi Telegram lỗi, thử lại với backoff; cùng yêu cầu luôn dùng lại cùng key. Bị mất ACK có thể nhận lặp cùng tin, không cam kết gửi đúng một lần.

ACK webhook thành công dùng **HtmlService** để trả HTTP trực tiếp; không đổi sang ContentService JSON vì Google redirect và Telegram có thể giữ/retry sự kiện dù bot đã xử lý. API kích hoạt vẫn trả JSON. `DeploymentChecks.gs` có hai hàm owner-run kiểm số lượng/duy nhất tồn kho, chữ ký challenge, danh tính bot, admin count và sức khỏe webhook; không in raw key/token/PEM. `last_error_date` cũ có thể còn sau sửa; kiểm `pending_update_count` cùng lệnh Telegram mới để xác nhận.

Apps Script vẫn có quota, giới hạn thời gian và có thể lỗi dịch vụ hoặc bị thu hồi quyền; không có bảo đảm hoạt động liên tục tuyệt đối. Lỗi trước khi Inbox ghi thành công chưa được bảo vệ bởi queue, và hành vi ACK/redirect của endpoint cần kiểm chứng bằng webhook thật. Khi vận hành phải kiểm tra executions, trigger, pending inbox/outbox và `getWebhookInfo` qua hàm che secret trước khi công bố bot hoạt động. Quy mô lớn nên đánh giá Cloudflare Workers/Queue hoặc dịch vụ tương đương, giữ Sheets làm giao diện quản trị; đây chưa phải phần đã triển khai.

## Luồng người dùng

1. Mở bot từ app hoặc Telegram, bấm Start.
2. Theo dõi fanpage, gửi ảnh minh chứng vào chat riêng.
3. Quản trị viên kiểm tra ảnh, bấm **Duyệt cấp key**.
4. Bot lấy một key `available` trong sheet Keys, gắn Telegram ID và gửi riêng.
5. Nhập key vào DitiMuse để kích hoạt. Dùng `/key` để lấy lại đúng key đã cấp.

**Mỗi Telegram ID chỉ có một key**, kể cả sau khi key bị thu hồi. Người dùng đổi username Telegram vẫn có cùng ID. Tạo tài khoản Telegram khác là ID khác; cơ chế này không chứng minh mỗi con người chỉ có một tài khoản. Bot không tự kiểm chứng lượt theo dõi Facebook; ảnh được người quản trị duyệt thủ công.

## Chuẩn bị trên máy phát triển DitiMuse

Chạy tại thư mục dự án:

```powershell
npm run license:setup -- --keys 100
```

Lệnh tạo RSA private key tại `licensing/private/issuer-private.pem`, CSV kho key mới trong cùng thư mục và cấu hình công khai `licensing/publisher.public.json`. Lần chạy sau giữ nguyên RSA key; không tự xoay khóa đã phát hành. Các tệp trong `licensing/private` không được đưa lên GitHub, gửi vào chat hoặc đóng gói cùng app.

Nếu chỉ clone repo bot, công cụ `setup-publisher.mjs` và `package.json` đã kèm sẵn trong gói, vẫn dùng được lệnh trên với Node 20+ mà không cài thêm dependencies. Sau cấu hình, chép **riêng** `licensing/publisher.public.json` sang đúng vị trí trong dự án DitiMuse để build app; private key chỉ dán vào Apps Script Properties.

## Đưa mã lên GitHub

Trong dự án DitiMuse chạy `npm run license:bot-package`, lấy thư mục `release/ditimuse-telegram-bot` hoặc gói ZIP đã chuẩn bị rồi đưa các file source vào repo. Giữ `.gitignore`. Không đưa thư mục `licensing/private`, CSV key thật, token hay file Script Properties đã điền vào repo. GitHub Actions không cần chạy bot: Apps Script nhận webhook và trả lời tự động; khi sửa code trên GitHub, vẫn phải cập nhật code/version deployment Apps Script tương ứng.

## Tạo Apps Script và bảng tính

1. Tạo dự án tại **script.google.com**; chép `Code.gs`, bật hiển thị manifest rồi chép `appsscript.json`.
2. **Project Settings → Script Properties**: đặt `TELEGRAM_BOT_TOKEN` bằng token của @ditisupport_bot; đặt `LICENSE_PRIVATE_KEY` bằng nội dung RSA PEM riêng vừa tạo. Đây là nơi lưu bí mật, không phải file source.
3. Chạy `initializeWorkbook`, tự cấp quyền Google theo các scope của dự án. Hàm tạo bảng tính riêng với các sheet **Keys / Requests / Outbox / Audit** nếu chưa có; không xóa dữ liệu cũ. Có thể đặt sẵn `SPREADSHEET_ID` để dùng bảng riêng hiện có.
4. Bot chưa có webhook: gửi `/start` từ tài khoản quản trị tới bot, chạy `findTelegramSenders` để xem danh sách ID người vừa gửi tin. Chọn đúng ID của mình, đặt `TELEGRAM_ADMIN_IDS`; nhiều quản trị viên phân cách bằng dấu phẩy. Không lấy người gửi đầu tiên làm quản trị tự động. Nếu bot đang có webhook khác, hàm dừng để người sở hữu kiểm tra.
5. Mở CSV riêng vừa tạo, chép **các dòng dữ liệu, bỏ dòng tiêu đề**, dán vào sheet Keys từ dòng trống tiếp theo. Giữ nguyên header; không ghi đè key đã cấp, không xóa Telegram ID của key đã thu hồi và không công khai bảng tính.
6. **Deploy → New deployment → Web app**: Execute as **Me**, access **Anyone**. Nếu tổ chức Google không cho anonymous web app, cần xử lý quyền với quản trị tổ chức hoặc đổi hạ tầng; không bỏ xác thực app để lách lỗi này.
7. Lấy URL `/exec`, chạy trên máy phát triển:

```powershell
npm run license:setup -- --script-url "https://script.google.com/macros/s/DEPLOYMENT_ID/exec" --keys 100
```

Lần này cập nhật URL công khai trong cấu hình app và tạo thêm một CSV mới nếu muốn bổ sung kho. Không bắt buộc nhập cả hai CSV; không nhập lại cùng key nhiều lần.

8. Đặt `LICENSE_SERVICE_URL` trong Script Properties bằng đúng URL `/exec` vừa lấy. Chạy `registerWebhook`, rồi `installRetryTrigger`; khi chạy từ editor, `getService().getUrl()` có thể chỉ trả URL phát triển. Webhook dùng secret riêng trong URL; hàm không ghi secret/token vào log. Nếu bot đã nối webhook khác, mã sẽ dừng, không tự chiếm/xóa luồng bot cũ.
9. Thử bằng một tài khoản Telegram khác quản trị: gửi minh chứng → duyệt → nhận key → `/key` nhiều lần vẫn cùng key. Chạy thử thu hồi/chuyển máy trước khi chia sẻ phần mềm.

Khi sửa mã Apps Script, cập nhật version của **deployment hiện có**, giữ URL `/exec` và RSA private key; tạo deployment/khóa mới tùy tiện sẽ làm app đã phát hành không nhận đúng issuer.

## Lệnh quản trị

Chỉ ID trong `TELEGRAM_ADMIN_IDS`, trong chat riêng với bot, mới được thực hiện:

| Lệnh | Hành vi |
| --- | --- |
| `/pending` | Danh sách yêu cầu đang chờ |
| `/approve <request_id>` | Duyệt minh chứng có ảnh và cấp/lấy lại một key |
| `/deny <request_id>` | Từ chối yêu cầu, người dùng gửi ảnh mới |
| `/revoke <license_id>` | Thu hồi, giữ nguyên chủ sở hữu Telegram |
| `/restore <license_id>` | Mở lại cùng key đã thu hồi, không phát key mới |
| `/resetdevice <license_id> <device_id_mới>` | Chuyển thẳng sang mã bản cài mới, tránh máy cũ tự gắn lại |

`/whoami` chỉ hiển thị ID của chính người gửi, không cấp quyền quản trị.

## Quy tắc dữ liệu và bảo mật

- **Keys**: license_id/key không đổi; `telegram_id` giữ suốt vòng đời key. Trạng thái chỉ dùng `available`, `active`, `revoked`. Đổi máy chỉ đổi `device_id` qua bot.
- **Requests**: minh chứng chờ duyệt; sau duyệt/từ chối xóa tham chiếu ảnh khỏi ô, giữ mã yêu cầu và bản quyền. Tin nhắn/ảnh đã gửi Telegram vẫn do Telegram quản lý.
- **Outbox**: giữ việc gửi khi Telegram lỗi. Trigger thử lại cùng key, không lấy key khác. Khi mất ACK, Telegram có thể nhận lại cùng thông báo; không cam kết gửi tin đúng một lần.
- **Audit**: ghi thao tác quản trị và mã bản quyền, không ghi raw key/token.
- Một Apps Script project quản lý một kho. `ScriptLock` bảo vệ các lần cấp/kiểm tra trong project; không chạy nhiều project độc lập ghi cùng kho và không sửa tay dữ liệu trong lúc bot cấp key. Khi hết kho hoặc phát hiện trùng key/chủ sở hữu, dừng cấp thay vì đoán hoặc cấp thêm.
- Bảng tính chứa raw key theo thiết kế quản lý kho: chỉ chia sẻ cho quản trị viên đáng tin; không publish to web, không đưa CSV lên repo, không để token/private key trong Sheet. Apps Script properties cũng phải thuộc cùng chủ quản trị.
- Telegram Bot API không phải chat mã hóa đầu cuối; key chỉ được gửi trong chat riêng của đúng Telegram ID. Không gửi mật khẩu Facebook, cookie hoặc phiên Muse cho bot.

## Kích hoạt app

App gửi key, mã bản cài ẩn danh và nonce tới Web App; không gửi ảnh/video, tài khoản hay cookie Muse. API chỉ ký xác nhận khi key đã được duyệt, đúng máy và chưa bị thu hồi. App kiểm RSA bằng public key đã nhúng, giữ key/xác nhận bằng DPAPI trên Windows. Không nhúng Bot Token hoặc RSA private key vào app.

Key vĩnh viễn nhưng xác nhận ký có hạn tối đa **24 giờ**; app online kiểm tra khoảng **5 phút/lần** và khi mở. Thu hồi không tức thì trên máy offline: xác nhận cũ còn dùng đến hạn. Đổi máy cũng chịu giới hạn này. Người có thể sửa binary/source và kiểm soát máy vẫn có thể tìm cách bỏ qua DRM; không hứa chống bẻ khóa tuyệt đối.

Sau khi cấu hình thật và kiểm tra webhook/API:

```powershell
npm run build:licensed
npm run dist:portable
```

`dist:portable` yêu cầu cấu hình cấp phép thật, không âm thầm tạo bản phát hành không có khóa. Đóng gói staging, kiểm gói và smoke đúng EXE trước khi thay bản chính. Không bật khóa trên bản đang dùng khi Web App chưa được triển khai.

Google Apps Script/Sheets có quota và giới hạn thực thi; đây là phương án nhỏ gọn cho giai đoạn đầu, không phải dịch vụ có SLA hoặc chống DDoS. Cần đánh giá quota trước khi phát cho nhiều người. Chưa có URL deployment, token và admin ID thật thì chỉ có thể kiểm thử bằng fixture, chưa thể tuyên bố bot đang chạy.
