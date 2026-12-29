# Handoff: editor kiểu draw.io cho lưu đồ và bảng CSDL

Mục tiêu của người dùng (SunPrime): một phần mềm có giao diện kiểu draw.io, vẽ được lưu đồ công việc
(swimlane) và kéo thả bảng cơ sở dữ liệu như trong công cụ SQL, rồi gộp với archify để xuất trang chuẩn.

Người mới nhận việc đọc [README.md](README.md) trước (cài đặt, dựng, thử, phát hành). Tệp này là nhật ký kỹ thuật theo từng phiên bản.

## Đã có (giai đoạn 1, nhánh `feat/erd-editor`)

`tools/swimlane-editor/swimlane-editor.html` là một file offline, có hai tab:

- **Lưu đồ**: như trước (kéo bước, nối mũi tên, đổi làn, xem trước bằng chính `renderSwimlane`).
- **Bảng CSDL** (mới, `erd-pane.js`): kéo bảng, thêm hoặc sửa cột, khóa PK/FK/UK, kéo chấm xanh ở mép một cột
  sang bảng khác để tạo khóa ngoại và quan hệ 1-N, sửa số lượng quan hệ (1/N, không bắt buộc, nhãn, nét đứt),
  thu phóng và kéo nền, hoàn tác, tự xếp, xuất JSON `erd`, xuất SVG, mở JSON `erd` hoặc `swimlane`,
  lưu file làm việc chứa cả hai sơ đồ.

Cách làm và ràng buộc đã kiểm bằng `archify finalize erd` (qua đủ 4 cổng):

- Mô hình dữ liệu chính là schema `erd` của archify. Bảng đặt bằng `pos` (tọa độ tự do), không dùng `layout.grid`.
  Spec dùng `row/col` được đổi sang `pos` khi mở.
- Bảng tự giãn rộng theo đúng công thức của archify (`erd/attribute-text-capacity`: chữ tên cột 11px, kiểu 10.5px,
  hệ số 0.6, lề 12px mỗi bên, cột khóa tối thiểu 30px).
- Bảng đè nhau bị báo lỗi (archify từ chối), bảng mới tự tìm chỗ trống.
- Khi xuất, tọa độ được dịch về dương và trường `tag` bị bỏ, vì archify chỉ vẽ nhóm (`erd/domain-not-drawn`)
  với bảng đặt theo ô lưới `row/col`.
- Bản xem trước ERD dùng đúng bộ vẽ archify (`renderErd` trong `archify/renderers/erd/render-erd-core.mjs`) trong một iframe;
  lớp kéo thả (chọn, dời bảng, kéo chấm xanh tạo khóa ngoại, nhấp đúp đổi tên) vẽ chồng lên trang đó theo `report`
  (bảng, từng dòng cột, đường nối). Khi archify từ chối bố cục (bảng đè nhau, khóa ngoại thiếu đích...), editor
  chuyển sang bản nháp riêng để người dùng kéo cho hết lỗi, rồi tự chuyển lại. Trang cuối cùng đã qua cổng
  kiểm tra vẫn chỉ có khi chạy `archify finalize erd`.
- **Chọn nhiều, sao chép dán, căn lề, lưới hút (tab Bảng CSDL)**: Shift + bấm thêm hoặc bớt bảng, Shift + kéo trên nền quét khung chọn, Ctrl/Cmd + A chọn tất cả; kéo một bảng trong nhóm dời cả nhóm, phím mũi tên dời một bước lưới (Shift: 50). Ctrl/Cmd + C, V, D sao chép, dán, nhân đôi (id mới, khóa ngoại giữa các bảng được dán trỏ sang bản sao, bản dán tự tìm chỗ trống). Thanh công cụ có nút căn trái, giữa, phải, trên, giữa dọc, dưới và chia đều ngang, dọc, cùng ô hút lưới (10, 20, 40). Chưa làm cho tab Lưu đồ, nơi bước nằm theo ô.
- **Quan hệ và nhóm (tab Bảng CSDL, chế độ xem archify)**: chọn một quan hệ rồi kéo vòng tròn ở đầu sang một dòng cột khác để đổi cột nối (đầu khóa ngoại chỉ đổi trong cùng bảng, đầu tham chiếu đổi được sang bảng khác); kéo ô vuông giữa một đoạn đường nối để dời đoạn đó, ghi `via` vào quan hệ (dời bảng thì `via` của các quan hệ liên quan bị gỡ). Gán nhóm (tag) cho nhiều bảng ở bảng bên phải; khung nhóm hiện trong editor, còn khung do archify vẽ cần "Xuất JSON lưới".
- **Lưu đồ**: Shift + bấm chọn nhiều bước, kéo một bước trong nhóm để dời cả nhóm (ô đích phải trống), Ctrl/Cmd + C, V, D sao chép, dán ở cuối quy trình kèm các mũi tên giữa các bước được chọn. Nút "In PDF" mở hộp thoại in của trang đang xem (trình xem có kiểu in riêng).
- **Nối lưu đồ với bảng CSDL**: mỗi bước có `tables` (id bảng). Ở tab Lưu đồ, bảng bên phải của bước có danh sách bảng để chọn và liên kết nhảy sang bảng; ở tab Bảng CSDL, bảng bên phải liệt kê các bước dùng bảng đó và nhảy ngược lại. Id không còn trong sơ đồ bảng được đánh dấu ⚠. Nút "Xuất trang chung" tạo một trang HTML có hai iframe (hai trang archify thật), bảng đối chiếu, và làm nổi bật phần liên quan ở bên kia khi bấm một bước, một bảng hoặc một dòng đối chiếu. Trang chung là trang bao do editor sinh, chưa qua cổng `finalize`.
- **Xuất JSON lưới** (nút trong tab Bảng CSDL): gom cột theo khoảng ngang chồng nhau, hàng theo đỉnh bảng gần nhau,
  ghi `row/col` kèm `tag` và `layout.mode: grid`. Nhóm không lấp đầy hình chữ nhật ô, hoặc hai bảng cùng ô, thì báo
  rõ ô nào lệch và không xuất file. Trước khi lưu, editor chạy thử `renderErd` trên file sắp xuất.

## Màn hình khởi động và trang vẽ tự do

- Khi mở, editor hiện màn hình khởi động (`#start`, mã trong `canvas-pane.js`): tạo mới (trang vẽ tự do, lưu đồ làn dọc, sơ đồ bảng CSDL), mở tệp, tiếp tục bản đang làm (tự lưu vào `localStorage` khóa `spcflowchart.autosave` mỗi 4 giây khi có thay đổi), xem ví dụ. Nút "Trang chủ" trên thanh công cụ gọi lại màn hình này. Đặt `window.__noStart = true` trước khi nạp để bỏ qua (dùng khi kiểm tự động).
- Tab "Vẽ tự do" (`canvas-pane.js`, mô hình `F`): bộ hình bên trái như draw.io (chữ nhật, bo góc, bầu dục, thoi, bình hành, lục giác, tam giác, hình trụ, đám mây, tài liệu, ghi chú, người dùng, bắt đầu hoặc kết thúc, chữ) và đường nối (thẳng, mũi tên, nét đứt, hai đầu, gấp khúc). Bấm hoặc kéo hình vào trang; chọn hình rồi kéo chấm xanh ngoài cạnh để nối; nhấp đúp để gõ chữ; kéo tay nắm đổi cỡ; Shift cộng bấm hoặc kéo khung để chọn nhiều; căn lề, chia đều, lên trước, ra sau; Cmd cộng C, V, D, Z, A; Cmd cộng cuộn thu phóng, Space cộng kéo để di chuyển trang. Xuất JSON (`diagram_type: "spc-freeform"`), SVG, PNG, in PDF. Bộ hình có 45 hình chia nhóm Chung, Lưu đồ, Mũi tên khối, UML, Hình cơ bản, và 8 loại đường (thẳng, mũi tên, nét đứt, hai đầu, gấp khúc, cong). Thêm: xoay hình (kéo vòng tròn phía trên hình, bước 15 độ, giữ Alt để xoay tự do), nhóm hình (Cmd + G, bỏ nhóm Cmd + Shift + G), kéo ô vuông giữa đường gấp khúc để dời đoạn giữa, nhiều trang (thanh trang ở góc dưới trái, nhấp đúp để đổi tên), mở và xuất tệp `.drawio` (nhập được cả bản nén và không nén; hình lạ được nhập thành chữ nhật). JSON của trang vẽ có `pages`. Chèn ảnh (nút "Chèn ảnh", kéo tệp ảnh vào trang, hoặc dán ảnh từ bộ nhớ tạm; ảnh lưu trong tệp dưới dạng data URL, tối đa 6 MB mỗi ảnh). Chữ trong hình có đậm, nghiêng, gạch chân. Xuất SVG, PNG, in PDF chỉ cho trang đang xem. Đây là sơ đồ riêng của editor, không phải sơ đồ archify, nên không qua `finalize`.

## Ứng dụng macOS (SPC Flowchart) và skill

- `tools/swimlane-editor/mac-app/`: vỏ Swift (WKWebView) bọc `swimlane-editor.html`. Dựng và cài: `node tools/swimlane-editor/build.mjs` rồi `tools/swimlane-editor/mac-app/build.sh --install` (vào `/Applications/SPC Flowchart.app`, bundle `local.sunprime.spcflowchart`, ký ad-hoc, arm64). Vỏ gọi các hàm của editor: `window.spcOpenJson(tên, nội dung)` (mở JSON từ Finder hoặc menu), `window.spcDirty()` (hỏi trước khi thoát), và nhận `spcPrint` (in trang archify bằng hộp in hệ thống).
- Skill `/spc_flowchart2`: nguồn ở `tools/swimlane-editor/skill/spc_flowchart2/SKILL.md`; chép thư mục đó vào `~/.claude/skills/`.
- Giao diện editor kiểu macOS nằm trong khối `<style>` của `swimlane-editor.src.html` (biến màu `--glass`, `--accent`...).

## Dự án trên Google Drive (4.5.0, chỉ bản web)

- `drive-pane.js`: `P.file = "gdrive:<mã tệp>"`, `diskCall(p, m)` chọn giữa `fileCall` (macOS) và `driveCall` (Drive); `mtime` là `version` của Drive. Ghi tự động: `projectSave` → `driveSoon` → `writeToDisk(…, quiet)`.
- Quyền xin là `drive.file`: chỉ thấy tệp do ứng dụng tạo hoặc người dùng đã chọn trong cửa sổ của Google. Tài liệu Google không nói chọn một thư mục có cho thấy tệp bên trong hay không, nên ứng dụng không dựa vào điều đó.
- Drive không có ghi kèm điều kiện: ứng dụng đọc lại tệp ngay trước khi ghi, vẫn còn khe hở rất ngắn. Bản cũ có trong lịch sử phiên bản của Drive.
- Đã thử với Google thật trên Chrome máy tính ngày 29/12/2026: đăng nhập, lưu mới, tự lưu, nhận bản sửa từ nơi khác, chọn tệp, đăng nhập lại. Chưa thử: iPhone thật (cửa sổ đăng nhập mở từ biểu tượng trên màn hình chính), hai tài khoản khác nhau, tệp chỉ có quyền xem.
- Cấu hình: `web-app/google.json`, cách tạo ở `web-app/README.md`.

## Bản iPhone, iPad (4.4.0)

- Không có vỏ Swift cho iOS. Bản điện thoại là trang web thêm vào màn hình chính (`web-app/`, đọc `web-app/README.md`), chạy ngoại tuyến bằng service worker.
- `touch-pane.js`: `touchOn(host, o)` giữ sự kiện `pointerType: touch`, quyết định ý của ngón tay rồi phát lại sự kiện chuột (`isTrusted` = false) cho các phần vẽ. Mỗi loại sơ đồ khai báo `probe` (chỗ này là tay nắm, đối tượng đang chọn hay không) trong `FRAME_TOUCH`; tay nắm được dò rộng thêm 19 điểm quanh ngón tay. Loại tab mới có thao tác kéo thì thêm một mục ở đó.
- `body.touch`: thiết bị cảm ứng. `body.phone`: cạnh ngắn tối đa 600 điểm, thanh công cụ xuống đáy, danh sách và bảng thuộc tính kéo lên từ đáy. `body.looking`: chế độ Xem của điện thoại, khác với `mode === 'view'` (trang archify hoàn chỉnh, ẩn trên điện thoại).
- Trên thiết bị cảm ứng, tệp xuất ra đi qua bảng chia sẻ (`shareOut`), in từ chính trang (`printHere`) vì Safari trên iPhone không in được khung con.
- Mới thử bằng Chrome giả lập cảm ứng, chưa thử trên iPhone thật: bàn phím ảo khi sửa chữ, bảng chia sẻ, in, và lề an toàn quanh tai thỏ.

## Dựng và kiểm

```bash
npm ci && npm --prefix archify ci
npm i --no-save esbuild
node tools/swimlane-editor/build.mjs                      # tạo lại swimlane-editor.html
node --test test/swimlane-editor.test.mjs
ARCHIFY_CHROME=/đường/dẫn/chrome node archify/bin/archify.mjs finalize erd in.json out.html \
  --quality showcase --out-dir <thư mục mới> --json
```

Nguồn chỉnh sửa: `swimlane-editor.src.html` (UI, lưu đồ), `erd-pane.js` (ERD, được chèn vào cùng thẻ `<script>`
chính để "Lưu file làm việc" giữ nguyên), `erd-seed.json` (ví dụ Dim - Fact), `build.mjs`, `browser-entry.mjs`.
Không sửa tay file `.html` đã dựng.

## Việc nên làm tiếp (theo thứ tự)

Không còn lỗi đã biết. Các việc chưa làm, xếp theo mức cần thiết:

1. Bật GitHub Actions trên kho này: kiểm tra tự động chưa từng chạy ở đây.
2. Thử trên máy thật những phần mới kiểm bằng máy: in ra máy in, mở tệp Word và Excel xuất ra bằng Office trên Windows.
3. Cài cho máy khác: app nhắm chip Apple và ký ad-hoc, nên macOS cảnh báo khi mở. Muốn phát rộng cần chứng thư Apple Developer; máy Intel cần dựng thêm bản x86_64.
4. Bản Windows: mới đánh giá là làm được, chưa bắt đầu. Bản web trong `web-app/` cũng cài được bằng Edge hoặc Chrome, nhưng chưa lưu đè thẳng vào tệp. Phần riêng cho macOS chỉ nằm trong `mac-app/main.swift`.

## Quy tắc khi làm

- Văn bản tiếng Việt trong sơ đồ và giao diện dùng văn phong hành chính chính xác, không giọng AI, không dấu gạch ngang dài.
- Mỗi công ty hoặc dự án xử lý riêng, không trộn dữ liệu giữa các thư mục con.
- Mỗi lần chạy `finalize` dùng `--out-dir` mới.


- **Trang vẽ tự do, bổ sung:** nhóm lồng nhau (`grp` lưu dạng `ngoài/trong`, bấm chọn cả nhóm ngoài cùng, Cmd + Shift + G bóc một cấp); đường cong kéo được điểm giữa (`cp`, chấm xanh giữa đường); In PDF ra mỗi trang vẽ một tờ. Chưa thử bằng chuột thật trong ứng dụng vì màn hình khóa.
- **Lớp (layer) trong trang vẽ tự do:** `F.layers` (id, name, hide, lock) và `F.curLayer` dùng chung cho mọi trang; mỗi hình hoặc đường nối ghi lớp ở `ly` (không có thì thuộc lớp dưới cùng). Ẩn lớp thì không vẽ, không xuất SVG, PNG, in; khóa lớp thì không chọn được bằng chuột. Bảng Lớp nằm cuối cột bên phải (`layersPanel`). Lớp được xuất và nhập qua `.drawio` (lớp dưới cùng giữ id "1", `visible="0"` là ẩn, `locked=1` là khóa; nhập gộp lớp theo tên giữa các trang).
- **In PDF trang archify:** CSS in đặt khung sơ đồ cao 122 mm và co svg theo khung. Đã đo trong ứng dụng: 185 mm và 158 mm đều tràn sang tờ thứ hai (hộp thoại in của macOS trừ thêm lề), nên hạ xuống 122 mm; nguyên nhân thật là `body` có `min-height: 100vh` và đệm 16 px nên luôn thừa một tờ; CSS in đã bỏ cả hai. Đã xem hộp thoại in trong ứng dụng: ví dụ lưu đồ ra đúng 1 tờ. Trang vẽ tự do: trang trống không được in.
- **Phiên bản:** số phiên bản nằm ở `tools/swimlane-editor/mac-app/VERSION` (hiện 2.4.0); `build.sh` ghi vào Info.plist, số bản dựng là số commit, và `build.mjs` in "Phiên bản …" ở màn hình khởi động. Chỉ giữ bản mới nhất: mỗi lần dựng xóa thư mục `build/`, `--install` thay hẳn bản trong /Applications, `--zip` tạo `build/SPC-Flowchart-<phiên bản>.zip` và xóa các zip cũ. Sửa tính năng thì tăng số trong VERSION trước khi dựng.
- **Điểm uốn cho đường thẳng (1.2.0):** chọn đường thẳng thì giữa mỗi đoạn có hình thoi nhỏ, kéo để thêm điểm uốn (`wp`); chấm tròn xanh là điểm đã có, kéo để dời, Alt + bấm để xóa. Điểm uốn đi qua `.drawio` (`Array as=points`). Đã thử: In PDF sơ đồ bảng CSDL ra 1 tờ, chèn ảnh (đọc, vẽ, xuất, nhập `.drawio`) kiểm bằng tệp ảnh thật trong trình duyệt. Hộp mở tệp của macOS không điều khiển được từ nền nên nút Chèn ảnh chưa bấm chọn tệp thật trong app.
- **Đường cong nhiều điểm (1.3.0):** đường cong dùng chung điểm uốn `wp` với đường thẳng; có điểm uốn thì vẽ đường cong trơn đi qua mọi điểm (Catmull-Rom), không có thì giữ dáng cũ. Tệp cũ có một điểm kéo (`cp`) vẫn đọc được. Đã kéo thêm điểm uốn bằng chuột thật trong ứng dụng (đường thẳng). Lớp lồng nhau không làm vì draw.io cũng không có lớp lồng.
- **Dự án nhiều tab, lịch sử, xuất (1.4.0):** `project-pane.js` (nhúng sau `canvas-pane.js`). Một dự án có nhiều tab (`sheets`: flow, erd, free), đặt tên, kéo đổi chỗ, đóng. Trình sửa vẫn làm việc trên ba biến `S`, `E`, `F`; đổi tab thì cất biến hiện tại vào tab rồi nạp tab kia (lịch sử hoàn tác từng tab giữ trong lúc mở app). Lưu tự động vào IndexedDB (`spcflowchart-store`, khóa `p:`, `i:`, `v:`, `vi:`; dự phòng localStorage), dự án chỉ được ghi sau thay đổi đầu tiên. Phiên bản: tự động mỗi 10 phút khi có thay đổi (giữ 20 bản), phiên bản đặt tên giữ đến khi xóa; khôi phục luôn lưu bản trước đó. Tệp dự án `.spcproj.json` (`diagram_type: spc-project`) mở được từ Finder và do MCP tạo. Hộp thoại Xuất: PDF (khổ A5 đến Tabloid hoặc tùy chỉnh mm, hướng, lề, nhiều tab mỗi tab một tờ), HTML (một tệp, thanh chọn tab), PNG (độ nét 1x đến 4x, nền trong), SVG; PNG và SVG nhiều tệp gộp .zip. PDF và HTML là vector nên độ nét luôn tối đa. Vỏ Swift nhận `{html, paperW, paperH, landscape}` qua `spcPrint`. Đã thử trong ứng dụng: 3 tab ra đúng 3 tờ, dự án còn nguyên sau khi thoát và mở lại, lưu phiên bản. Chưa thử trong ứng dụng: khôi phục phiên bản, khổ A3 và dọc, PNG và zip.
- **MCP (1.4.0):** `tools/swimlane-editor/mcp/server.mjs` (README cùng thư mục), 15 công cụ `spc_*`, đã gắn vào Claude Code mức user. Test: `test/swimlane-mcp.test.mjs`.
- **Kho mẫu (1.5.0):** `library-pane.js` (nhúng sau `project-pane.js`). Mẫu xếp theo nhóm cấp 1, 2, 3 (`cats` là danh sách đường dẫn; mẫu có `path` dài 1 đến 3, nằm ở cấp nào cũng được). Cửa sổ Kho mẫu: cây nhóm (thêm, đổi tên, xóa nhóm; xóa thì mẫu bên trong lên cấp trên), thẻ mẫu, tìm, lọc loại, "Dự án mới", "Thêm vào dự án", sửa tên và nhóm, xóa, nhập và xuất cả kho (`.spclib.json`). "Lưu làm mẫu" (thanh dự án) lưu tab đang xem hoặc cả dự án, chọn hoặc gõ mới ba cấp nhóm. Kho là MỘT tệp JSON dùng chung với MCP: `~/Library/Application Support/SPC Flowchart/library.json`; vỏ Swift đọc ghi qua `spcLib` (`LibraryHandler`, trả lời bằng `WKScriptMessageHandlerWithReply`), trình duyệt thường dùng IndexedDB. Kho khởi tạo có 2 mẫu ví dụ. MCP có 4 công cụ `spc_library_*`. Đã thử trong app: mở Kho mẫu, thẻ mẫu seed, mẫu do MCP lưu hiện trong app sau khi mở lại.
- **Trang chủ, tệp trên đĩa, phiên bản, chia đôi (2.0.0 đến 2.1.1):** `home-pane.js` (nhúng sau `library-pane.js`).
  - **Trang chủ** thay màn hình khởi động: thanh bên (Gần đây, Đã ghim, Dự án, Trên đĩa, Kho mẫu, Đang mở), lưới thẻ có ảnh thu nhỏ (`miniSvg`, lưu trong chỉ mục `i:`), tìm, chọn nhiều bằng vòng tròn trên thẻ, thanh nổi "Mở song song" và "So sánh", menu ba chấm (mở, mở ở khung phải, ghim, phiên bản, đổi tên, hiện trong Finder, xóa).
  - **Tệp nối đĩa:** vỏ Swift có cầu `spcFile` (`FileHandler`): `open` (chọn nhiều tệp), `saveAs`, `write`, `read`, `stat`, `reveal`, `widen`. Dự án có `file`, `fileMtime`, `fileHash`. Lưu (Cmd+S) ghi đè tệp đã nối, Lưu thành (Shift+Cmd+S) hỏi chỗ lưu; menu Tệp có Trang chủ, Mở, Lưu, Lưu thành. Tệp `.json` lẻ hoặc `.drawio` mở ra thành dự án chưa nối tệp (`source`), Lưu hỏi chỗ lưu `.spcproj.json`.
  - **Mỗi lần Lưu tạo một phiên bản** kèm tóm tắt tự động (`diffProject`, `diffSummary`: "+2 bước, sửa 1 mục"). Có ô đặt tên và ghim (hộp thoại `saveSheetDialog`).
  - **Trình duyệt phiên bản** (`openVersionBrowser`): dòng thời gian, xem trước (`miniSvg`), ba chế độ Bản cũ, So sánh, Hiện tại, danh sách thay đổi theo tab; hành động Khôi phục (lưu bản hiện tại trước), Mở bản sao (tab mới), Mở song song, Nhân bản thành tệp, Đặt tên và ghim, Xóa.
  - **Tệp đổi bên ngoài** (ví dụ Claude qua MCP): app đọc `stat` mỗi 3 giây; nếu nội dung khác thì hiện thanh vàng So sánh, Tải lại từ đĩa (giữ bản cũ trong phiên bản), Giữ bản của tôi.
  - **Chia đôi:** khung phải là một bản trình sửa thứ hai trong `iframe` (`srcdoc` của chính trang, cờ `__embed`), nạp bằng `spcLoadProject`; app tự nới cửa sổ tối thiểu 1500 pt. Nút ← → chép phần đang chọn qua `spcCopyOut` và `spcPasteIn` (lưu đồ chép kèm làn, bảng, hình). Chỉ chép được giữa tab cùng loại.
  - **Co dãn và ẩn hiện bảng:** bảng thuộc tính bên phải, bảng hình của tab Vẽ tự do và thanh bên trang chủ đều kéo mép đổi độ rộng (nhấp đúp trả mặc định), có nút ẩn hiện, nhớ trong localStorage `spcflowchart.ui`. Menu Hiển thị: Cmd+Option+I (bảng phải), Cmd+Option+P (bảng hình hoặc thanh bên trang chủ).
  - Đã thử trong app: trang chủ, mở nhiều tệp từ Finder, Lưu ra tệp thật có phiên bản và tóm tắt, tệp đổi bên ngoài rồi tải lại, trình duyệt phiên bản, mở bản cũ song song, ẩn và kéo thanh bên trang chủ, ẩn bảng phải. Chưa thử bằng chuột thật: chép ← → giữa hai khung (đã kiểm bằng script), ẩn và kéo bảng hình tab Vẽ tự do, hộp chọn nhiều tệp "Mở…" của macOS, Cmd+S qua menu.
- **Bộ hình dùng cho mọi sơ đồ (2.2.0):** tab Lưu đồ và Bảng CSDL do archify vẽ nên không chứa hình tự do. Nút "Vẽ thêm lên sơ đồ" (thanh công cụ lưu đồ và bảng) chụp sơ đồ đang xem thành nền (`captureDiagram`: nhân bản svg trong iframe, ghi sẵn kiểu đã tính vào từng phần tử, lưu ở `data.backdrop` {w,h,inner,from,srcId}) rồi mở một tab Vẽ tự do mới dùng nền đó, khóa không chọn được, có đủ bảng hình. Nền hiện ở trang đầu, nằm trong xuất PDF, HTML, PNG, SVG. Bảng bên phải của tab đó có "Cập nhật nền" (chụp lại từ tab gốc, `refreshBackdrop`) và "Gỡ nền". Bộ hình mới: Làn và quy trình (làn dọc, làn ngang, nhóm nét đứt, cột mốc, quy trình con) và Bảng CSDL (bảng, bảng nhỏ, khóa chính, ghi chú nguồn). Biểu tượng bánh răng cạnh ô tìm mở menu chọn bộ hình hiện trong bảng, có sẵn Hiện tất cả, Chỉ quy trình, Chỉ CSDL, nhớ trong localStorage `spcflowchart.palhide`. Đã thử trong app: bấm nút từ tab CSDL, thấy nền sơ đồ thật, thêm bảng CSDL từ bảng hình, menu bộ hình. Kéo thả hình từ bảng hình bằng chuột giả lập không chạy (HTML5 drag); bấm vào hình để thêm thì chạy.
- **Sửa nội dung sơ đồ ở tab "vẽ thêm" (2.2.1):** nền là ảnh chụp nên không sửa trực tiếp được. Nhấp đúp vào sơ đồ (hoặc nút "Sửa sơ đồ gốc" ở bảng bên phải) nhảy sang tab gốc để sửa; quay lại tab vẽ thêm thì nền tự chụp lại nếu tab gốc đã đổi (`srcHash`, bọc `activateSheet`). Alt + nhấp đúp vẫn thêm ô chữ.
- **Bảng CSDL sửa được trong canvas vẽ tự do (2.3.0, 2.3.1):** hình mới `erd` (bảng có tên, ghi chú nguồn, danh sách trường `attrs` {name, type, key pk|fk|uk}); chiều cao tự theo số trường (`erdH`, đồng bộ trong `fNorm`). Chọn bảng thì bảng bên phải có danh sách trường: đổi khóa, tên, kiểu, lên xuống, xóa, thêm (Enter ở trường cuối tự thêm trường mới). Chọn bảng cũng hiện chấm xanh cạnh từng trường; kéo chấm sang trường của bảng khác tạo đường nối quan hệ gắn đúng trường (`{shape, port: l|r, row}`, gấp khúc, đầu 1 và N, sửa đầu ở bảng đường nối). Nhấp đúp vào trường để sửa tên. Xóa hay đổi chỗ trường thì các đường nối tự cập nhật chỉ số dòng. Nút "Sửa tự do trên canvas" (thanh công cụ lưu đồ và bảng CSDL) chuyển cả sơ đồ thành hình sửa được trong tab mới (bảng CSDL thành bảng sửa được kèm đường nối theo khóa ngoại; lưu đồ thành làn, bước, mũi tên), có thể trộn thêm hình quy trình. Tab gốc giữ nguyên. Đã thử trong app: chuyển sơ đồ mẫu, chọn bảng, kéo nối trường với trường. Chưa làm: xuất .drawio giữ trường của bảng (hiện chỉ xuất khung).
- **Quan hệ giữa bảng kiểu Power Pivot và Power BI (2.4.0):** trong canvas vẽ tự do.
  - **Thao tác tự nhiên:** rê chuột vào một trường thì dòng sáng lên và hiện hai chấm nối ngay, không cần chọn bảng trước (`hoverErd`, `fHoverRow`); kéo chấm sang trường khác là có quan hệ (gắn đúng trường, gấp khúc, đầu 1 và N). Nút "Nối trường" bật chế độ kéo thẳng từ thân một trường. Nhấp đúp vào trường sửa tên ngay trên canvas (`erdEdit`; Tab sang kiểu dữ liệu, Enter xuống trường kế và tự thêm trường khi hết, Esc hủy, mũi tên lên xuống), nhấp đúp tiêu đề sửa tên bảng, nút + dưới bảng đang chọn thêm trường (`erdAddField`).
  - **Bảng quản lý quan hệ** (nút "Quan hệ…", hoặc nhấp đúp vào một đường nối giữa hai bảng, hoặc nút trong bảng thuộc tính của đường nối): danh sách mọi quan hệ, mỗi dòng chọn bảng và trường hai đầu, số lượng 1:1, 1:N, N:1, N:N, kiểu nét (liền là đang hoạt động, đứt là không hoạt động, chấm, đứt chấm), màu (bảng chọn màu), hướng lọc (mũi tên giữa đường: không, A đến B, B đến A, hai chiều), đảo đầu, xóa, và dòng "Thêm quan hệ" tạo mới. Đường nối giữa hai bảng cũng có các tùy chọn này trong bảng thuộc tính. Thuộc tính cạnh mới: `dstyle`, `fdir`, `ca`, `cb`.
  - Đã thử trong app: mở bảng quản lý quan hệ; chuyển sơ đồ, thêm trường, kéo nối trường. Thao tác di chuột, nhấp đúp và Tab, Enter đã kiểm bằng script trong trình duyệt, chưa bằng chuột thật.

## 2.5.x–2.6.0 (canvas tự do)
- Bấm vào một trường của bảng CSDL đang được chọn → mở ô sửa tại chỗ (`erdEdit`, có chốt blur `born`); Esc bỏ trường trống mới thêm.
- 2.6.0: làm sáng quan hệ như Power BI. `litEdges()` trong canvas-pane.js: rê vào một trường → chỉ đường của trường đó sáng; chọn bảng/đường → các đường liên quan sáng (viền xanh), phần còn lại mờ (opacity .18). Chỉ vẽ khi `withUi`, nên xuất PNG/PDF/HTML không bị ảnh hưởng.

## 2.7.x (quan hệ có màu, rê chuột và nhấp đúp)
- `relColor(e)`: mỗi quan hệ bảng–bảng tự có màu riêng (băm theo id, bảng `REL_COLORS`), trừ khi người dùng chọn màu (hai màu xám mặc định cũ `#1d1d1f` và `#4b5563` coi như chưa chọn). `relStripes()` vẽ vạch màu 4px bên trái mỗi trường tham gia quan hệ, trùng màu đường. Có trong cả bản xuất.
- Rê chuột (nhẹ): vào trường hoặc vào đường quan hệ → đường liên quan sáng, đường khác mờ, hai trường hai đầu được tô màu. Chỉ khi chỉnh sửa.
- Nhấp đúp (ghim): vào trường hoặc tiêu đề bảng → `fPin`, giữ sáng cho tới khi nhấp đúp lại cùng chỗ, bấm vùng trống hoặc Esc; bảng không liên quan mờ còn 30%.
- Sửa trường: bấm vào trường của bảng đang chọn, chờ 280ms mới mở ô sửa (nhấp đúp huỷ ô sửa để ghim). Nhấp đúp vào đường quan hệ vẫn mở hộp thoại quan hệ.

## 2.8.0 (hết đè chữ + thẻ ghi chú trường)
- Hàng trường bảng CSDL: tên và mô tả mỗi bên một nửa bề rộng, dài thì cắt "…" (không còn đè nhau). Chấm vàng ở góc phải hàng = trường có ghi chú (`attrs[i].note`).
- `fieldNote()`: rê/bấm vào trường hiện thẻ nổi (tên, bảng, khoá, mô tả, ghi chú, danh sách "Nối với" kèm màu và kiểu quan hệ). Ghi chú nhập ở bảng thuộc tính bên phải, ô "ghi chú" của từng trường. Ẩn khi kéo thả hoặc rời canvas.

## 2.9.x (đối chiếu trang tham khảo: chú giải, ghi chú có cấu trúc)
- Chú giải quan hệ (`legendPanel`, bảng phải khi chưa chọn gì): mỗi quan hệ một dòng "bảng.trường → bảng.trường", màu, kiểu; bấm dòng = ghim sáng (`fPin={edge}`), bấm mắt = ẩn/hiện đường (`e.off`, ẩn cả trong bản xuất, `fFree` bỏ qua khi bấm chuột).
- Ghi chú trường có cấu trúc: `attrs[i].note` (ý nghĩa), `who` (ai cấp), `ex` (ví dụ), `use` (ok|mid|no, dùng nối?). Nhập trong mục "ghi chú…" dưới từng trường ở bảng phải. Thẻ nổi `fieldNote()` hiện đủ mục + "Nối với"; bấm hay rê đều hiện. Rê vào đường quan hệ hiện `edgeNote()`.
- Bảng thuộc tính bị vẽ lại sau mỗi lần lưu: `freePanel()` nay giữ ô đang gõ (chữ + con trỏ); Tab trong danh sách trường chuyển sang ô kế bằng code (không mất con trỏ).
- Lưu ý khi thử từ xa (computer-use): cửa sổ ở nền nên ô sửa tại chỗ tự đóng sau ~0,3s do mất focus; người dùng thật không bị.
- Test: `node --test test/*.test.mjs` → 3253 đạt, 5 lỗi sẵn có ở đóng gói Skill (clean-skill-staging, skill-installation: archify.zip lệch SKILL.md, update-notifier), không liên quan editor.

## 3.0.0–3.1.3 (xuất .drawio giữ trường, thanh công cụ kiểu Office)
- `.drawio`: bảng CSDL xuất thành swimlane + mỗi trường một ô con (`<id>_r<i>`), đường nối trỏ vào ô trường, đầu đường dùng ER (ERone/ERmany), màu theo `relColor`, nét theo `dashOf`. Test: `test/swimlane-drawio-export.test.mjs` (chạy hàm thuần của canvas-pane.js trong vm).
- Thanh công cụ gom nhóm bấm mới xổ: `<span class="mnu"><button class="mbtn">…</button><div class="pop">…</div></span>`. Nhóm: Chèn, Công cụ (lưu đồ); Xem, Chèn, Xuất trang (vẽ tự do); Xem, Xuất bảng (bảng CSDL); Xuất, Tệp (chung); Dự án (thanh dự án: chia đôi, phiên bản, kho mẫu, lưu làm mẫu). Mã id nút giữ nguyên nên mọi handler cũ vẫn chạy.
- Mã xổ nằm trong một `<script>` riêng ngay sau `#projBar` (KHÔNG để cuối script chính, có thể không chạy). Danh sách được chuyển ra `document.body` khi mở (position fixed) vì `.bar` có backdrop-filter nên cắt phần tử fixed bên trong. Esc, bấm ngoài hoặc chọn một việc thì đóng.
- ⚠ Khi thử bằng computer-use: `build.sh --install` KHÔNG tự mở lại bản mới nếu app đang chạy. Phải `pkill -x "SPC Flowchart"` rồi `open -a "/Applications/SPC Flowchart.app"`. Mã cửa sổ (window_id) không đổi = đang xem bản cũ.

## 3.1.4–3.1.6 (sửa lỗi khởi động do thanh công cụ mới)
- Lỗi: `canvas-pane.js` chèn "Nối trường" và "Quan hệ…" bằng `$('barFree').insertBefore(.., $('bFImg'))`, nhưng `bFImg` nay nằm trong nhóm Chèn nên ném lỗi `NotFoundError` và mã khởi động dừng (app vào thẳng trình sửa, Trang chủ không mở). Sửa: neo vào `$('bFImg').closest('.mnu')`.
- Cách bắt lỗi JS nhanh không cần cửa sổ app: `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --enable-logging=stderr --v=0 --virtual-time-budget=6000 --dump-dom file://…/swimlane-editor.html 2>&1 >/dev/null | grep CONSOLE`.
- Mã mở/đóng menu nằm ĐẦU script chính (test `swimlane-editor.test.mjs` yêu cầu đúng 2 khối `<script>` thường: bộ vẽ rồi script chính).
- Khi thêm nút vào thanh: nếu mã khác chèn trước/sau một nút theo id, nhớ nút đó có thể đang nằm trong `.pop`.
- `archify.zip` dựng lại bằng Node 22.23.5 (zlib 1.3.1-e00f703) qua nvm: `nvm use 22 && bash scripts/build-zip.sh`. Toàn bộ test: 3264 đạt, 0 lỗi (Node 22).

## 3.2.0 (co dãn cửa sổ tự do)
- `main.swift`: `window.minSize` hạ từ 980×620 xuống 360×300.
- CSS: dưới 820px bảng thuộc tính, bảng hình và thanh bên trang chủ tự ẩn (nút bật/tắt vẫn dùng được ở cỡ lớn hơn); dưới 560px thanh dự án xuống dòng.

## 3.2.1 (cửa sổ luôn mở ở Space và màn hình đang dùng)
- `main.swift`: `collectionBehavior = [.moveToActiveSpace, .fullScreenAuxiliary]` (mở ở Space hiện tại, kể cả khi Space đó là app toàn màn hình như cửa sổ Claude), và nếu khung đã lưu nằm ngoài màn hình có con trỏ thì căn lại giữa màn hình đó.
- `build.sh --install`: chờ app cũ thoát hẳn, `pkill` nếu còn, rồi mới thay và mở lại, nên cài lại luôn thấy bản mới.

## 3.2.2 (mở ra màn hình ngoài, nơi cửa sổ Claude chính nằm)
- `main.swift` `targetScreen()`: chọn màn hình có cửa sổ Claude lớn nhất (qua `CGWindowListCopyWindowInfo`), nếu không thì màn hình không phải "Built-in", cuối cùng mới theo con trỏ. Nếu tâm khung đã lưu không nằm trong màn hình đó thì căn giữa lại ở đó.
- Khung xem trong Claude (phụ): `.claude/launch.json` trên máy của người dùng có cấu hình `spc-flowchart` (cổng 8731) để mở trình sửa dạng trang web trong khung trình duyệt của Claude. Không nằm trong kho mã.

## 3.2.3 (xếp sát bên phải cửa sổ Claude Code)
- `main.swift` `frameBesideClaude()`: lấy cửa sổ "Claude" đang ở phía trước (thứ tự trước ra sau của `CGWindowListCopyWindowInfo`), đặt app ngay mép phải của nó, cùng đỉnh và chiều cao, rộng hết phần còn lại của màn hình đó. Nếu phần trống dưới 520px (Claude chiếm gần hết màn hình) thì rơi về `targetScreen()` (căn giữa ở màn hình có cửa sổ Claude lớn nhất). Chạy mỗi lần mở app, nên kích thước kéo tay lần trước không được giữ.

## MCP (cập nhật sau bản 3.2.3)
- Thêm `spc_free_erd` (bảng CSDL có trường + quan hệ trường với trường, card 1:1|1:N|N:1|N:N, nét solid|dash|dot|dashdot, màu) và `spc_field_note` (note/who/ex/use của trường) cho tab vẽ tự do; `spc_guide` có chủ đề `free_erd`. Helper `freePage()`/`d_sync()` dùng chung. Test mới trong `test/swimlane-mcp.test.mjs`.
- `spc_export` vẫn chỉ xuất HTML/PDF cho tab lưu đồ và bảng CSDL; xuất `.drawio` và PNG của tab vẽ tự do làm trong app.
- Skill: bản trong kho (`tools/swimlane-editor/skill/spc_flowchart2/SKILL.md`) đã thêm hai công cụ mới; bản đã cài ở `~/.claude/skills` chưa chép lại.

## 3.2.4 (không để mất phần trên của cửa sổ)
- Nguyên nhân: cửa sổ lớn hơn hoặc trải qua hai màn hình (khi bố trí màn hình đổi) nên phần trên, gồm thanh công cụ, nằm ngoài vùng hiển thị; không liên quan đến thu phóng giao diện.
- `main.swift`: `clampToOneScreen()` ép khung cửa sổ nằm trọn trong vùng hiển thị của một màn hình mỗi lần mở; `windowWillUseStandardFrame` để nút phóng to xanh chỉ lấp đầy màn hình đang chứa cửa sổ.

## 3.3.0 (liên kết giữa các tab: bấm bước thì mở quy trình khác)
- Dữ liệu: lưu đồ giữ `S.links = {idBước: "Tên tab đích"}` (archify không biết khóa này nên `out()` xóa nó, và `page()` của MCP bỏ nó trước khi kiểm). Vẽ tự do: `shape.link = "Tên tab đích"`. Đích tìm theo tên tab (không phân biệt hoa thường); đổi tên tab thì `retitleLinks()` cập nhật mọi liên kết trỏ tới; đích không còn thì báo "không còn" trong danh sách chọn.
- Giao diện: bảng thuộc tính của bước/hình có ô "mở tab" + nút "Đi tới"; dấu ↗ xanh ở góc bước/hình có liên kết. Lưu đồ: chế độ xem bấm bước là chuyển tab, đang sửa thì Cmd/Ctrl + bấm. Vẽ tự do: Cmd/Ctrl + bấm. Chưa làm cho sơ đồ bảng CSDL.
- Xuất HTML nhiều tab (app và `spc_export`): bước có liên kết bấm được, trang trong iframe gửi `postMessage({spcGoto})` cho thanh tab. Đã thử trong trình duyệt thật.
- MCP: công cụ `spc_link {links:[{tab,id,to}]}`; `to:""` gỡ liên kết. Test trong `test/swimlane-mcp.test.mjs`.
- ⚠ `projectFileText` và `pSnapshot` chỉ chép `data` của tab: liên kết nằm trong `data.links` nên được lưu cùng.


## 3.4.0 Bước trải nhiều làn (span)

- Schema `swimlane.schema.json` thêm `span` (số nguyên ≥1) cho bước; `swimlane-core.mjs` tính bề rộng `nodeW + (span-1)*laneW`, tâm giữa các làn, chiếm nhiều ô khi kiểm xung đột; validators sinh lại bằng `npm --prefix archify run generate:validators`.
- Trình sửa: bước đang chọn có 2 ô vuông ở góc dưới (kéo để trải sang trái hoặc phải, `resizeRange`, `blocker`), ô "Trải ra bao nhiêu làn" trong bảng thuộc tính; kéo bước rộng thì chặn trong khuôn làn, không hoán đổi với bước khác.
- MCP: `spc_flow_add_steps` nhận `span`.
- Lưu ý: trong `mutate()` bản dữ liệu `S` bị thay, nên hàm sửa phải tra lại bước theo id bên trong, không giữ tham chiếu cũ.
- Nhấp đúp ô cột phụ (ví dụ Biểu mẫu) để sửa tại chỗ (`editDesc(id, col)`); ô trống và ô gộp nhiều bước (spans) vẫn sửa qua bảng thuộc tính hoặc JSON.

## 3.5.0 Ô trống, ô gộp, liên kết bảng CSDL
- Cột phụ: nhấp đúp ô trống để nhập (`emptyCellRect`, ô thuộc bước đầu tiên của hàng theo thứ tự làn); nhấp đúp ô gộp (`t:'span'`) để sửa, để trống thì xóa ô gộp. Chọn nhiều bước ở các hàng khác nhau rồi bấm "Gộp ô cột …" (`mergeCells`) để tạo ô gộp; archify báo lỗi nếu chồng nhau và editor tự hoàn tác. Đánh đổi: vùng cột phụ khi có cột phụ nay bắt chuột (kéo nền để cuộn trang không còn ăn ở đó).
- Bảng CSDL: `E.links` {idBảng: tênTab}; bảng thuộc tính có ô chọn tab, Cmd/Ctrl+bấm bảng để đi, huy hiệu ↗ ở chế độ archify, `erdOut` bỏ `links`, HTML xuất bấm chuyển tab được, MCP `spc_link` nhận cả tab bảng CSDL.
- Kiểm bằng ba agent Haiku (ô trống/ô gộp/liên kết) trên trình duyệt, báo cáo đạt hết sau một vòng sửa lỗi ô trống.


## 3.6.0 Kéo giãn theo nấc nhỏ
- `span` thành số lẻ (≥1, độ rộng tính bằng làn) và thêm `offset` (0..1, dịch phải trong làn). Trình sửa: kéo ô vuông hai góc dưới theo nấc 1/8 làn, Shift nhảy cả làn; ô nhập "Độ rộng" và "Dịch sang phải" trong bảng thuộc tính; chặn khi chạm ô có bước khác (`blocker` theo khoảng, `cellRange`). Archify: `laneFirst/laneLast` là các ô làn hộp chạm tới.

## 4.0.0 và 4.1.0 Nhiều loại sơ đồ, sơ đồ lồng nhau

Loại tab và mẫu:
- `kinds-pane.js` giữ danh sách loại tab `KIND`; hợp đồng của mỗi loại (vẽ, hoàn tác, liên kết, xuất, kiểm tra...) ghi ở đầu tệp. Chín loại archify dùng chung `diagram-pane.js` và `core/diagram-*.mjs`, lưu là `kind: "dia"` với `data.diagram_type`.
- Danh mục mẫu: `core/gallery.mjs`, nội dung ở `core/starters-*.mjs`, dạng viết ngắn ở `core/starters-kit.mjs`.
- `core/` không dùng DOM, chạy được trong Node; `index.mjs` xuất lại tất cả. Hai tệp xuất trùng tên thì tên đó mất không báo, nên kiểm trước khi thêm.

Chức năng:
- Sơ đồ lồng nhau: `core/links.mjs`, `core/peek.mjs`, `links-pane.js`. Bấm đối tượng có liên kết thì sơ đồ kia hiện trong cửa sổ nhỏ, "Mở tab" để sang hẳn. Khối `embed` hiện sơ đồ của tab khác trên trang vẽ.
- Bảng dữ liệu, nhập Excel và SQL, xuất Word và Excel, trách nhiệm, kiểm tra lỗi: `grid-pane.js`, `docs-pane.js`, `core/{cells,checks,docx,xlsx,sql,report}.mjs`.
- Tìm và thay (`core/find.mjs`, `find-pane.js`, tệp này giữ cả phím tắt chung), nhận xét và trình chiếu (`core/notes.mjs`, `review-pane.js`), in nhiều tờ (`core/print.mjs`).
- Nhập Mermaid: `core/mermaid.mjs`, hộp thoại `openMermaid` trong `docs-pane.js`; dán mã vào trang vẽ hoặc mở tệp `.mmd` cũng được. Loại chưa đọc được (gitGraph, journey, C4...) báo rõ tên.
- Ảnh PNG, SVG mang theo dữ liệu để mở lại sửa: `core/carry.mjs`, tùy chọn trong hộp Xuất; đọc được cả ảnh của draw.io. Nhận xét không đi theo ảnh.
- "Hình của tôi" trong khay hình (`canvas-panel.js`, lưu trong ứng dụng ở khóa `myshapes`), bản rút gọn CSDL (`reduceErd`).
- Cửa sổ hẹp dưới 820 điểm, gồm cả khi mở hai khung: nút ẩn hiện mở khung thuộc tính và khay hình đè lên hình.

Ứng dụng macOS (`main.swift`):
- Trang chỉ đọc, ghi được tệp người dùng đã chọn trong hộp thoại hoặc mở từ Finder; danh sách giữ ở UserDefaults `allowedFiles`. Tệp liên kết từ bản cũ được hỏi một lần.
- Thoát mà tệp liên kết chưa có thay đổi mới: hỏi lưu, giữ trong ứng dụng, hoặc ở lại (`spcQuitState`, `spcQuitSave`).
- Cửa sổ có cờ `fullScreenAuxiliary` để mở được trên app toàn màn hình khác, nhưng cờ đó chặn toàn màn hình của chính nó: `toggleFull` đổi cờ khi vào và trả lại khi ra.
- Phần web bị macOS đóng thì nạp lại và mở dự án gần nhất (`webViewWebContentProcessDidTerminate`); hai lần trong 20 giây thì báo người dùng.
- Sao lưu tự động (4.2.0): `backup-pane.js` gửi chữ của dự án, `BackupStore` trong `main.swift` chọn chỗ ghi `~/Library/Application Support/SPC Flowchart/Sao lưu/<id>/<ngày>_<giờ>.spcproj.json` và tỉa bớt (24 bản mới nhất, thêm một bản mỗi ngày trong 30 ngày). Chép sau mỗi lần lưu trong app, tối đa một lượt mỗi phút; lúc mở app thì quét và chép bù. Khôi phục luôn tạo dự án mới. Khi thử hãy đặt biến `SPC_FLOWCHART_BACKUP` sang thư mục khác. Bản chạy trong trình duyệt không có sao lưu.
- Tab hỏng: `loadSheet` bắt lỗi, đặt `badTab` và hiện `KIND.bad`; `storeSheet` không ghi đè dữ liệu của tab đó.
- Lệnh Cắt, Sao chép, Dán gửi phím cho trang rồi gửi sự kiện bộ nhớ tạm, như trình duyệt.

MCP: `mcp/draw.mjs` chạy bộ vẽ lấy từ `swimlane-editor.html` nên phải dựng lại tệp đó sau khi sửa mã; `mcp/server.mjs` chứa các công cụ, dùng chung `core/` với trình sửa.

Lưu ý khi sửa nhiều tab: `storeSheet()` chép trạng thái đang mở đè lên `P.sheets[P.active].data`. Sửa thẳng dữ liệu của tab đang mở thì phải gọi `loadSheet` ngay, trước lần `storeSheet` kế tiếp.

An toàn: giá trị đọc từ tệp không được đưa thẳng vào SVG. Dùng `safeShape`, `color`, `num`, `xesc`, `cleanSvg`, `safeUrl`, `normFree` cho mọi phần vẽ hoặc nhập mới.

Sơ đồ cây: `foldTree` (`browser-entry.mjs`) gập các nhánh có `collapsed` ngay trong svg, dùng cho hình đang sửa, ảnh và PDF; trang HTML tự gập bằng mã của archify. Bấm dấu trừ, cộng cạnh nút để gập, mở; tìm tới một nút đang bị ẩn thì nhánh tự mở. Khối `embed` xuất qua MCP là nét vectơ (`vectorOf`), mỗi khối một lượt Chrome.

## MCP biểu đồ (sau 4.2.0, chỉ đổi MCP, không đổi ứng dụng)
- `core/chart-guide.mjs`: hướng dẫn từng loại (`CHART_USE`), gợi ý loại theo câu hỏi và bảng số (`suggestCharts`), soát biểu đồ (`checkChart`). Tệp này chưa đưa vào `core/index.mjs`, nên trình sửa chưa dùng; muốn hiện gợi ý trong app thì xuất nó ở đó và dựng lại.
- Công cụ `spc_chart_help`, `spc_chart`, chủ đề `spc_guide` `chart` và `app`, năm mẫu yêu cầu (`prompts`). Số thập phân từ JSON phải qua `cellText`, vì chữ "1.234" được đọc là một nghìn hai trăm ba mươi tư.
- Nguyên tắc viết bằng lời của dự án, không chép nội dung sách. Không đưa tệp sách hoặc ghi chú sách vào kho công khai này.

## Kho tri thức (4.3.0)

- `core/knowledge.mjs`: dữ liệu và luật của kho, không cần trình duyệt. `BUILTIN` là phần có sẵn (ba quyển sách và quy tắc riêng của ứng dụng); kho riêng của người dùng là `knowledge.json` cạnh `library.json`, ứng dụng và MCP cùng đọc, ghi. Định dạng quy tắc ghi ở đầu tệp.
- Quy tắc tác động qua bốn trường: `prefer` (từ khóa trong câu hỏi → loại biểu đồ), `avoid`, `limit`, `need`. `suggestCharts` và `checkChart` trong `core/chart-guide.mjs` chỉ đọc kho, nên sửa kho là đổi cả hai. Quy tắc không có bốn trường này chỉ để tra cứu.
- Kho riêng thắng phần có sẵn khi ngang nhau. Mã quy tắc có sẵn sinh theo thứ tự trong từng sách: chỉ thêm vào cuối sách, không chèn giữa, vì người dùng có thể đã tắt theo mã.
- Ứng dụng không tự đọc sách. Claude đọc rồi gọi `spc_knowledge_add` (mẫu yêu cầu `hoc_sach`). Kho mã này công khai: chỉ đưa vào quy tắc viết bằng lời của mình, không đưa nội dung sách.
- Tệp kho hỏng thì cả hai bên từ chối ghi, để không mất nội dung cũ.
- Giao diện: `knowledge-pane.js`. Kịch bản thử: `dev/scenarios/act-kb.mjs`.
