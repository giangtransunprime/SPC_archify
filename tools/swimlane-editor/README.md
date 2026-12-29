# SPC Flowchart

Phần mềm vẽ sơ đồ: lưu đồ làn dọc, bảng CSDL, trang vẽ tự do và chín loại sơ đồ của archify, nhiều tab trong một dự án.
Toàn bộ trình sửa là một tệp `swimlane-editor.html` chạy không cần mạng. Ứng dụng macOS là lớp vỏ Swift bọc tệp đó. Máy chủ MCP cho
Claude Code tạo và sửa cùng loại tệp dự án (`.spcproj.json`).

Kho này là bản rẽ nhánh của [tt-a1i/archify](https://github.com/tt-a1i/archify). Phần của SPC Flowchart nằm trong `tools/swimlane-editor/`,
`test/swimlane-*.test.mjs` và một số sửa đổi trong `archify/`.

## Bắt đầu

Cần: Node 22 trở lên, Google Chrome (để thử và để MCP xuất PDF, PNG). Dựng ứng dụng macOS cần thêm máy chip Apple,
công cụ dòng lệnh Swift (`xcode-select --install`) và Python có Pillow (`python3 -m pip install Pillow`).

```bash
git clone --filter=blob:none https://github.com/giangtransunprime/SPC_archify
cd SPC_archify
npm ci && npm --prefix archify ci && npm i --no-save esbuild
node tools/swimlane-editor/build.mjs
open tools/swimlane-editor/swimlane-editor.html
```

Lịch sử kho nặng khoảng 600 MB; `--filter=blob:none` chỉ tải phần đang dùng.

## Mã nguồn

| Chỗ | Việc |
|---|---|
| `swimlane-editor.src.html` | Giao diện, kiểu dáng, khung trang. **Sửa tệp này, không sửa `swimlane-editor.html`** (tệp dựng ra) |
| `*-pane.js` | Từng phần của trình sửa, được ghép vào chung một thẻ `<script>`: `flow-pane.js` lưu đồ, `erd-pane.js` bảng CSDL, `canvas-pane.js` và `canvas-panel.js` vẽ tự do, `diagram-pane.js` chín loại archify, `project-pane.js` dự án và tab, `home-pane.js` trang chủ, tệp, phiên bản, `backup-pane.js` sao lưu, `knowledge-pane.js` kho tri thức, `export-pane.js` xuất |
| `core/` | Phần tính toán không đụng tới trang web, dùng chung cho trình sửa và MCP |
| `browser-entry.mjs`, `build.mjs` | Gói bộ vẽ archify và ghép mọi thứ thành một tệp HTML |
| `mac-app/` | Ứng dụng macOS, xem [mac-app/README.md](mac-app/README.md) |
| `web-app/` | Bản iPhone, iPad: trang web thêm vào màn hình chính, xem [web-app/README.md](web-app/README.md) |
| `mcp/` | Máy chủ MCP, xem [mcp/README.md](mcp/README.md) |
| `skill/spc_flowchart2/` | Skill cho Claude Code; chép thư mục vào `~/.claude/skills/` |
| `dev/` | Điều khiển Chrome và các kịch bản thử bằng chuột, phím |

Quyết định thiết kế và các lỗi đã gặp theo từng phiên bản: [HANDOFF.md](HANDOFF.md). Đọc trước khi sửa lớn.

## Thử

```bash
node --test test/swimlane-*.test.mjs                 # vài phút
tools/swimlane-editor/dev/scenarios/run.sh           # chuột và phím thật trong Chrome, khoảng 4 phút
tools/swimlane-editor/dev/scenarios/run.sh erd       # chỉ các kịch bản có chữ "erd"
```

Kịch bản chạy trên `swimlane-editor.html` đã dựng, nên phải dựng lại trước. Khi sửa bất cứ gì trong `archify/`, chạy thêm
`bash scripts/build-zip.sh` rồi `node --test test/release-package-gates.test.mjs`.

## Phát hành

1. Tăng số trong `mac-app/VERSION`, dựng lại `swimlane-editor.html`, chạy hai nhóm thử ở trên.
2. Ghi thay đổi đáng nhớ vào `HANDOFF.md`, commit cả tệp HTML đã dựng.
3. `tools/swimlane-editor/mac-app/build.sh --zip --install` cài vào `/Applications` và tạo gói `mac-app/build/SPC-Flowchart-<phiên bản>.zip`.

Gói chỉ chạy trên máy chip Apple, macOS 12 trở lên. Ứng dụng chưa có chứng thư của Apple, nên máy khác mở lần đầu sẽ bị chặn:
vào Cài đặt hệ thống, mục Quyền riêng tư và bảo mật, bấm Vẫn mở.

## Dữ liệu của người dùng

Dự án nằm trong bộ nhớ của ứng dụng trên từng máy, không nằm trong kho mã. Bản sao lưu tự động và kho mẫu ở
`~/Library/Application Support/SPC Flowchart/`. Khi thử ứng dụng, đặt biến `SPC_FLOWCHART_BACKUP` và `SPC_FLOWCHART_LIBRARY` sang chỗ khác
để không ghi lẫn vào dữ liệu thật. Không đưa tệp dự án của khách hàng vào kho này.

## Kho tri thức

Ứng dụng có sẵn 60 quy tắc chọn và trình bày biểu đồ: 45 quy tắc rút từ ba quyển *Storytelling with Data*, *Let's Practice!*, *Storytelling with You* (viết lại bằng lời của mình), 15 quy tắc riêng của ứng dụng. Mở ở Trang chủ, mục **Kho tri thức**.

- **Khi vẽ:** *Chèn → Biểu đồ theo câu hỏi…* đề xuất loại biểu đồ kèm nguồn; cửa sổ dữ liệu của biểu đồ có phần *Nhận xét theo kho tri thức*.
- **Thêm sách:** Claude Code đọc sách rồi ghi quy tắc vào kho qua MCP (mẫu yêu cầu `hoc_sach`). Ứng dụng không tự đọc sách.
- **Kho riêng** nằm ở `~/Library/Application Support/SPC Flowchart/knowledge.json`, mỗi máy một tệp; chuyển sang máy khác bằng *Xuất kho riêng* và *Nhập từ tệp…*.
- Kho mã này công khai: không đưa tệp sách, bản trích hay kho riêng vào đây.
