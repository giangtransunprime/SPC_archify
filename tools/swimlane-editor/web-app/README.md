# SPC Flowchart trên iPhone và iPad

Cùng một trình sửa với ứng dụng macOS, đóng thành trang web thêm được vào màn hình chính và chạy khi không có mạng.
Không cần App Store, Xcode hay tài khoản Apple Developer. Không có phần máy chủ: dự án nằm trong bộ nhớ của điện thoại, hoặc trên Google Drive của người dùng nếu đã bật.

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
- Dự án lưu trên Google Drive thì tự lên Drive và tự nhận bản mới (xem mục dưới). Dự án chỉ nằm trong ứng dụng thì không có đồng bộ hay sao lưu tự động. **Xóa biểu tượng là mất các dự án trong đó**, nên lưu ra tệp những dự án cần giữ.

## Dự án trên Google Drive

Trang web chỉ là ứng dụng. Dự án là tệp `.spcproj.json` trong Google Drive; ai được xem hay sửa do quyền chia sẻ trên Drive quyết định.

- Mở trang web là hỏi ngay: đăng nhập Google Drive, hoặc làm việc trên máy này. Không có mạng thì vào thẳng dữ liệu trên máy.
- Trang chủ, **Google Drive**: mở dự án, đổi thư mục lưu. Chia sẻ thư mục hoặc tệp thì làm trên Google Drive như bình thường.
- Dự án người khác chia sẻ phải được chọn một lần ở **Chọn dự án được chia sẻ…**, sau đó có sẵn trong danh sách.
- Thay đổi tự lên Drive sau vài giây; bản mới của người khác được nhận trong khoảng 15 giây. Hai người cùng sửa một dự án thì ứng dụng hỏi, không tự ghi đè và không trộn hai bản.
- Phiên đăng nhập kéo dài khoảng một giờ, hết phiên thì bấm **Kết nối**.
- Bản macOS không cần phần này: lưu dự án vào thư mục Google Drive trên máy là dùng chung được một tệp.

### Bật lần đầu (chủ dự án làm, khoảng 10 phút)

Trong [Google Cloud Console](https://console.cloud.google.com/), tên mục có thể thay đổi đôi chút:

1. Tạo một dự án mới. Ghi lại **Project number** (số dự án).
2. **APIs & Services → Library**: bật **Google Drive API** và **Google Picker API**.
3. **Google Auth Platform**: đặt tên ứng dụng, chọn đối tượng **External**. Ở **Data Access** thêm đúng một quyền `.../auth/drive.file`. Ở **Audience** bấm **Publish app**; để ở trạng thái Testing thì quyền hết hạn sau 7 ngày.
4. **Clients → Create client → Web application**: mục **Authorized JavaScript origins** điền `https://giangtransunprime.github.io`. Không cần client secret, không đưa nó vào đâu cả.
5. **Credentials → Create credentials → API key**: giới hạn theo trang web `https://giangtransunprime.github.io/*` và chỉ cho **Google Picker API**.
6. Tạo tệp `web-app/google.json` rồi chạy `publish.sh`:

```json
{ "clientId": "….apps.googleusercontent.com", "apiKey": "…", "appId": "số dự án" }
```

Ba giá trị này nằm trong trang web nên ai cũng xem được; giới hạn ở bước 4 và 5 là thứ ngăn người khác dùng chúng. Tệp này không đưa vào git; `publish.sh` tự lấy lại từ trang đang chạy khi máy chưa có. Không có thì ứng dụng không hiện Google Drive.

Đã tạo ngày 29/12/2026 trong dự án Google Cloud của chủ kho, đang ở trạng thái Testing: người dùng mới phải được thêm ở **Audience → Test users**.

## Cách làm

`touch-pane.js` đứng trước các phần vẽ, nhận sự kiện ngón tay rồi phát lại thành sự kiện chuột, nên phần vẽ không phải biết tới cảm ứng.
Thử bằng `dev/scenarios/run.sh act-touch` (Chrome giả lập iPhone 390 × 844).

`drive-pane.js` cho tệp trên Drive đi qua đúng các bước của tệp trên đĩa trong `home-pane.js` (đọc, ghi, nhận ra tệp đã đổi). Thử bằng
`dev/scenarios/run.sh act-drive`, dùng Google Drive giả lập.
