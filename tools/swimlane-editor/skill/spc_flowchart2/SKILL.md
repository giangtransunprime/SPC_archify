---
name: spc_flowchart2
description: Vẽ và sửa sơ đồ cho SunPrime bằng ứng dụng SPC Flowchart và máy chủ MCP spc-flowchart: lưu đồ quy trình làn dọc, bảng CSDL (ERD, Dim - Fact), kiến trúc, trình tự, luồng dữ liệu, trạng thái, lớp, cây tổ chức, dòng thời gian, tư duy, Gantt, biểu đồ, trang vẽ tự do; nhiều sơ đồ nối nhau trong một dự án. Dùng khi cần vẽ hoặc sửa sơ đồ, chuyển mã Mermaid, bảng Excel hay SQL thành sơ đồ, hoặc xuất HTML, PDF, Word, Excel.
---

# SPC Flowchart 2

Bản mở rộng của `spc-flowchart`, dùng nhánh `main` của repo `giangtransunprime/SPC_archify` (bản fork của `tt-a1i/archify`).

## Chuẩn bị

- Repo mặc định: `~/Downloads/spc_vba/SPC_archify`. Nếu không có, hỏi người dùng chỗ để repo, đừng tự clone đè lên chỗ khác.
- Đọc trước: `CLAUDE.md`, `AGENTS.md`, `tools/swimlane-editor/HANDOFF.md`.
- Chrome cho cổng kiểm tra: `ARCHIFY_CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"`.
- Không cài, cập nhật hay gỡ bản archify nào ngoài thư mục repo. Không push thẳng vào `main`; báo người dùng trước khi tạo pull request.

## Chọn loại sơ đồ

| Cần vẽ | `diagram_type` | Ví dụ để bắt chước |
|---|---|---|
| Quy trình theo vai trò, có hình thoi, cột mô tả | `swimlane` | `archify/examples/order-fulfilment.swimlane.json`, `training-process.swimlane.json` |
| Bảng CSDL, khóa chính, khóa ngoại, quan hệ 1-N | `erd` | `archify/examples/orders.erd.json`, `sales-notes.erd.json` |

Đọc `archify/schemas/<loại>.schema.json` trước khi dùng trường mới.

## Lưu đồ làn dọc (swimlane)

- Hình bước: `step`, `decision`, `terminator` (bầu dục, bước đầu và cuối), `subprocess` (hai vạch bên).
- Cột phụ sau cột mô tả: `layout.columns` (tối đa 2, mỗi cột có `id`, `title`, `width`, `spans` tùy chọn). Mỗi bước điền `cells: { "<id cột>": "chữ" }`. Ô gộp nhiều bước dùng `spans`.
- `steps[].tables`: danh sách id bảng CSDL bước đó đọc hoặc ghi. Archify không kiểm id; editor và trang chung kiểm.
- Đường vòng ngược nhiều làn: đặt `fromSide: "left", toSide: "left"` để đi qua lề trái khi hai mũi tên trùng đường.

## Sơ đồ bảng (erd)

- Bảng đặt bằng `pos` hoặc `row/col` (cần `layout.mode: "grid"`). Nhóm (`tag`) chỉ được vẽ thành khung khi các bảng cùng nhóm đặt theo lưới và lấp đầy một hình chữ nhật ô.
- `layout.anchor: "column"`: đường nối chạy tới đúng dòng cột (cột khóa ngoại và cột được tham chiếu).
- `layout.cardinalityStyle: "text"`: đầu đường hiện 1 hoặc N thay cho chân chim. `relationships[].hue`: màu đường nối (một trong sáu màu theme), kèm vạch màu ở dòng cột.
- Ghi chú nguồn bảng: `entities[].sublabel`, dùng `**đậm**` để nhấn. Cột: `description` (tooltip), `details` (tối đa 6 cặp nhãn, giá trị, hiện thẻ khi rê chuột), `style` (`muted` cột mờ, `manual` cột tự gõ không nối).
- `relationships[].via`: điểm uốn đặt tay (tọa độ tuyệt đối, vuông góc).

## Làm nhanh bằng MCP (ưu tiên khi có)

Nếu công cụ `spc_*` có sẵn (máy chủ MCP `spc-flowchart`, xem `tools/swimlane-editor/mcp/README.md`), dùng chúng thay vì đọc schema. Làm việc trên tệp `.spcproj.json` mà ứng dụng mở được.

1. Tìm mẫu gần giống trước: `spc_library_list` (kho của người dùng), `spc_gallery` (mẫu có sẵn). Có mẫu thì tạo tab từ mẫu rồi sửa bằng `spc_edit`.
2. Có sẵn nội dung dạng chữ (Mermaid, bảng Excel, SQL, dàn ý): `spc_from_text`.
3. Vẽ từ đầu: `spc_project_create` -> `spc_flow_add_steps`, `spc_flow_connect`, `spc_erd_add_tables`, `spc_free_add`; loại khác: `spc_guide topic=<loại>` rồi `spc_sheet_set`.
4. Quy trình nhắc tới quy trình khác hoặc tới dữ liệu: mỗi sơ đồ một tab, nối bằng `spc_link` (bấm vào bước thì sơ đồ kia hiện ngay trên trang), hoặc đặt khối `embed` của tab đó lên trang vẽ tự do.
5. `spc_validate`, xem các mục "Sai" và "Cần xem", rồi `spc_export` (html, pdf, docx, xlsx, sql, png) và `spc_open`.

- Biểu đồ số liệu: `spc_chart_help` (goal và rows) để chọn loại, `spc_chart` để vẽ, sửa hết mục "Sai" và "Cần xem" nó báo. Tiêu đề là câu kết luận lấy đúng từ số liệu, ghi đơn vị, nguồn, kỳ; không tự thêm số. Cần làm báo cáo sâu hơn thì đọc thêm skill `spc_dashboard` nếu có.
- Kho tri thức: đề xuất và nhận xét của hai công cụ trên lấy từ `spc_knowledge` (ba quyển Storytelling with Data có sẵn). Người dùng đưa sách mới thì đọc hết sách, rút quy tắc bằng lời của mình (không chép câu trong sách), chạy `spc_knowledge_add` với `preview=true` cho họ xem, họ đồng ý mới ghi.
- Người dùng hỏi cách tự làm trong ứng dụng: `spc_guide topic=app`.
- Bước do nhiều bộ phận cùng làm: `span` (số làn trải ra, tính từ làn của bước sang phải, có thể lẻ như 1.5) và `offset` (dịch phải, 0 đến 1); các ô nó phủ không được có bước khác.
- Bảng CSDL trên trang vẽ tự do, nối trường với trường: `spc_free_erd`, ghi chú từng trường bằng `spc_field_note`.
- Người dùng nhận xét trong app: đọc bằng `spc_note`, sửa xong thì `op=done`.

## Kiểm bắt buộc

Mỗi lần chạy `finalize` dùng `--out-dir` mới:

```bash
ARCHIFY_CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  node archify/bin/archify.mjs finalize <swimlane|erd> in.json out.html --quality showcase --out-dir <thư mục mới> --json
```

Phải qua đủ 4 cổng: validate, deliver, check, browser-check. Không báo xong khi còn cổng không qua.

## Ứng dụng SPC Flowchart (kéo thả)

- Mở `/Applications/SPC Flowchart.app`. Một dự án gồm nhiều tab thuộc 12 loại, tự lưu, có lịch sử phiên bản. Tạo tab từ danh mục mẫu, từ mã Mermaid, từ bảng Excel hoặc SQL; mở được `.drawio`, `.mmd`, Excel và ảnh PNG, SVG có kèm dữ liệu.
- Có tìm và thay cả dự án, nhận xét, trình chiếu, in nhiều tờ, chép thành ảnh, "Hình của tôi", xuất PDF, HTML, Word, Excel, SQL, PNG, SVG, `.drawio`. Trang vẽ tự do không qua `finalize`.
- Dựng lại sau khi sửa editor: `node tools/swimlane-editor/build.mjs`, rồi `tools/swimlane-editor/mac-app/build.sh --install`. Không sửa tay file `swimlane-editor.html`.
- Kiểm editor và MCP: `node --test test/swimlane-editor*.test.mjs test/swimlane-mcp.test.mjs`.

## Văn phong

Chữ tiếng Việt trong sơ đồ, giao diện và tài liệu dùng văn phong hành chính chính xác, không giọng AI, không dùng dấu gạch ngang dài. Mỗi công ty hoặc dự án xử lý riêng, không trộn dữ liệu giữa các thư mục con.
