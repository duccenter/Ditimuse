# Nguồn và giấy phép binary media

DitiMuse gọi FFmpeg/FFprobe như chương trình riêng. Các binary phân phối nguyên bản, chưa sửa. Giấy phép thành phần mã nguồn mở giữ nguyên quyền của người nhận; điều khoản miễn phí của Diticoms không thay thế các giấy phép này.

- FFmpeg: 6.1.1-essentials_build-www.gyan.dev, GPLv3, gcc 12.2.0; nguồn theo README đi kèm: https://github.com/FFmpeg/FFmpeg/commit/e38092ef93 . Cấu hình và các thư viện liên kết nằm trong FFMPEG-BUILD-SOURCE.txt. Nguồn/build của nhà cung cấp: https://www.gyan.dev/ffmpeg/builds/ và https://github.com/eugeneware/ffmpeg-static .
- FFprobe: 4.0.2, GPLv3, gcc 7.3.1 (20180722), từ ffprobe-static 3.1.0 / Zeranoe. Nguồn FFmpeg tương ứng phiên bản: https://github.com/FFmpeg/FFmpeg/tree/n4.0.2 . Kho wrapper/build provenance: https://github.com/descriptinc/ffmpeg-ffprobe-static . MIT của wrapper không phải giấy phép binary.
- GPLv3: https://www.gnu.org/licenses/gpl-3.0.html ; bản giấy phép FFmpeg có trong FFMPEG-GPL.txt và resources/licenses. Các tham chiếu này ghi nguồn/build đã xác định, không phải xác nhận kiểm toán pháp lý hay bảo đảm tái tạo byte-for-byte toàn bộ thư viện tĩnh.

Xem THIRD_PARTY_NOTICES.md cho Electron, React, fonts và Muse companion.
