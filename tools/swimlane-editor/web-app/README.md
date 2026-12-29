# SPC Flowchart trên iPhone và iPad

Cùng một trình sửa với ứng dụng macOS, đóng thành trang web thêm được vào màn hình chính và chạy khi không có mạng.
Không cần App Store, Xcode hay tài khoản Apple Developer. Không có phần máy chủ: dự án nằm trong bộ nhớ của điện thoại.

## Dựng

```bash
node tools/swimlane-editor/build.mjs
node tools/swimlane-editor/web-app/build.mjs    # ra web-app/dist, không đưa vào git
```

Bản đang chạy: <https://giangtransunprime.github.io/SPC_archify/> (nhánh `gh-pages`, GitHub Pages). Cập nhật sau mỗi phiên bản:

```bash
tools/swimlane-editor/web-app/publish.sh
```

Muốn đặt ở nơi khác thì đưa thư mục `dist` lên một địa chỉ **https** (GitHub Pages, Cloudflare Pages hoặc máy chủ tệp tĩnh bất kỳ). Địa chỉ `http` mở được
nhưng không chạy ngoại tuyến. Mỗi lần đưa bản mới lên, điện thoại tự tải ở nền và dùng từ lần mở sau.

## Cài lên iPhone

1. Mở địa chỉ bằng Safari, bấm nút Chia sẻ, chọn **Thêm vào MH chính**.
2. Mở bằng biểu tượng vừa thêm. Safari và biểu tượng có bộ nhớ riêng: dự án tạo trong Safari không hiện trong ứng dụng đã thêm.

## Cách dùng

| Thao tác | Kết quả |
|---|---|
| Kéo một ngón, chụm hai ngón | Dời khung nhìn, thu phóng |
| Chạm | Chế độ Xem: mở liên kết. Chế độ Sửa: chọn đối tượng |
| Kéo đối tượng đang chọn, kéo chấm hoặc góc | Dời, nối, đổi cỡ |
| Chạm hai lần | Sửa chữ |
| Nhấn giữ | Danh sách lệnh |
| Chọn nhiều | Chạm thêm từng đối tượng, hoặc kéo trên nền để khoanh vùng |

Dự án mở ra ở chế độ **Xem** để không dời nhầm; bấm **Sửa** ở góc trên khi cần chỉnh.

## Chuyển dự án và sao lưu

- Từ Mac sang iPhone: lưu dự án ra tệp vào iCloud Drive hoặc gửi AirDrop, rồi trên iPhone chọn **Mở tệp**.
- Từ iPhone ra ngoài: bấm **Lưu**, chọn Lưu vào Tệp, AirDrop hoặc ứng dụng khác.
- Không có đồng bộ tự động và không có bản sao lưu tự động trên điện thoại. **Xóa biểu tượng là mất các dự án trong đó**, nên lưu ra tệp những dự án cần giữ.

## Cách làm

`touch-pane.js` đứng trước các phần vẽ, nhận sự kiện ngón tay rồi phát lại thành sự kiện chuột, nên phần vẽ không phải biết tới cảm ứng.
Thử bằng `dev/scenarios/run.sh act-touch` (Chrome giả lập iPhone 390 × 844).
