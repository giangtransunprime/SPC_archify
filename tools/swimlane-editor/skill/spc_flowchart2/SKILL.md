---
name: spc_flowchart2
description: Vẽ lưu đồ làn dọc (swimlane) và sơ đồ bảng CSDL (ERD) bằng repo SPC_archify của SunPrime, kiểm bằng cổng finalize của archify, chỉnh bằng ứng dụng SPC Flowchart. Dùng khi cần lưu đồ quy trình có cột thời gian và biểu mẫu, sơ đồ Dim - Fact có ghi nguồn từng bảng, đường nối tới đúng cột, hoặc trang chung nối lưu đồ với bảng CSDL.
---

# SPC Flowchart 2

Bản mở rộng của `spc-flowchart`, dùng nhánh `feat/erd-editor` của repo `giangtransunprime/SPC_archify` (bản fork của `tt-a1i/archify`).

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

Nếu công cụ `spc_*` có sẵn (máy chủ MCP `spc-flowchart`, xem `tools/swimlane-editor/mcp/README.md`), dùng chúng thay vì đọc schema: `spc_guide` (hướng dẫn ngắn) -> `spc_project_create` -> `spc_flow_add_steps` / `spc_flow_connect` / `spc_erd_add_tables` -> `spc_validate` -> `spc_export` -> `spc_open`. Làm việc trên tệp `.spcproj.json` mà ứng dụng mở được. Mọi thao tác ghi đều được archify kiểm trước khi lưu. Có kho mẫu nhóm cấp 1-2-3 dùng chung với app: `spc_library_list` để tìm mẫu, `spc_library_use` để tạo dự án hoặc thêm tab từ mẫu, `spc_library_save` để lưu thành mẫu; ưu tiên dùng mẫu có sẵn trước khi vẽ từ đầu. Cổng finalize đầy đủ vẫn chạy bằng `spc_finalize` hoặc lệnh dưới đây. Bảng CSDL sửa tự do trong trang vẽ tự do (trộn với hình lưu đồ, nối trường với trường, quan hệ tự có màu): `spc_free_erd` để thêm bảng và quan hệ `"Bang.cot"`, `spc_field_note` để ghi ý nghĩa, ai cấp, ví dụ, dùng nối cho từng trường. Nối quy trình này sang quy trình khác trong cùng dự án (bấm một bước thì mở tab kia): `spc_link`.

## Kiểm bắt buộc

Mỗi lần chạy `finalize` dùng `--out-dir` mới:

```bash
ARCHIFY_CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  node archify/bin/archify.mjs finalize <swimlane|erd> in.json out.html --quality showcase --out-dir <thư mục mới> --json
```

Phải qua đủ 4 cổng: validate, deliver, check, browser-check. Không báo xong khi còn cổng không qua.

## Ứng dụng SPC Flowchart (kéo thả)

- Mở `/Applications/SPC Flowchart.app`. Một dự án gồm nhiều tab (lưu đồ, bảng CSDL, vẽ tự do), đặt tên từng tab, mọi thay đổi tự lưu, có lịch sử phiên bản để khôi phục; xuất PDF hoặc HTML chọn tab, khổ giấy, lề. Xuất cũ: xuất JSON, JSON lưới, HTML archify, trang chung, in PDF.
- Màn hình khởi động: tạo trang vẽ tự do, lưu đồ làn dọc, sơ đồ bảng CSDL, mở tệp, tiếp tục bản đang làm (tự lưu). Tab Vẽ tự do có 45 hình và các loại đường nối như draw.io, xoay, nhóm, nhiều trang, chèn ảnh, chữ đậm nghiêng, mở và xuất `.drawio`, xuất JSON, SVG, PNG, PDF (không phải sơ đồ archify, không qua `finalize`).
- Dựng lại sau khi sửa editor: `node tools/swimlane-editor/build.mjs`, rồi `tools/swimlane-editor/mac-app/build.sh --install`. Không sửa tay file `swimlane-editor.html`.
- Kiểm editor: `node --test test/swimlane-editor.test.mjs`.

## Văn phong

Chữ tiếng Việt trong sơ đồ, giao diện và tài liệu dùng văn phong hành chính chính xác, không giọng AI, không dùng dấu gạch ngang dài. Mỗi công ty hoặc dự án xử lý riêng, không trộn dữ liệu giữa các thư mục con.

Bước do nhiều bộ phận cùng làm: đặt `span` (số làn trải ra, tính từ làn của bước sang phải) khi thêm bước bằng `spc_flow_add_steps`; các ô nó phủ không được có bước khác.

Bảng CSDL cũng nối được sang tab khác bằng spc_link (id = id bảng).
Độ rộng bước có thể lẻ (`span` 1.5) và dịch phải bằng `offset` (0..1).
