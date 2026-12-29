# SPC Flowchart MCP

Máy chủ MCP (stdio, không cần cài thư viện) để Claude Code hoặc ứng dụng MCP khác tạo, sửa, kiểm và xuất sơ đồ mà không phải đọc schema archify. Làm việc trên tệp dự án `.spcproj.json`, đúng tệp ứng dụng SPC Flowchart mở và lưu.

## Gắn vào Claude Code

```bash
claude mcp add --scope user spc-flowchart -e ARCHIFY_CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" -- node "$PWD/tools/swimlane-editor/mcp/server.mjs"
```

Ứng dụng MCP khác: lệnh là `node <repo>/tools/swimlane-editor/mcp/server.mjs`, giao thức stdio.

## Công cụ

| Công cụ | Việc |
|---|---|
| `spc_guide` | Hướng dẫn rất ngắn; `topic` là loại tab (kèm ví dụ dữ liệu tối thiểu), `shapes`, `free_erd`, `link`, `export` |
| `spc_chart_help` | Chọn biểu đồ theo câu hỏi hoặc bảng số; khi nào dùng, cách đọc, dạng bảng của từng loại |
| `spc_chart` | Vẽ một hoặc nhiều biểu đồ từ bảng số, tự chọn loại và xếp chỗ, báo điểm cần sửa; sửa biểu đồ đã có theo `id` |
| `spc_knowledge` | Kho tri thức: xem sách, tìm quy tắc, bật tắt, xóa phần đã thêm |
| `spc_knowledge_add` | Dạy ứng dụng từ sách mới: ghi các quy tắc rút ra; `preview` để xem trước, báo chỗ trùng và chỗ trái |
| `spc_gallery` | Tìm trong danh mục mẫu có sẵn, trả về id để tạo tab |
| `spc_project_create`, `spc_project_info` | Tạo dự án với tab trống hoặc tab từ mẫu; xem nhanh các tab (ít token) |
| `spc_tab` | Thêm, đổi tên (liên kết tự đổi theo), nhân bản, chuyển chỗ, chọn, xóa tab |
| `spc_from_text` | Tạo tab từ mã Mermaid, bảng bước chép từ Excel, câu lệnh SQL hoặc mã dbdiagram, dàn ý |
| `spc_edit` | Sửa hoặc xóa từng đối tượng theo id; mũi tên và tham chiếu liên quan tự gỡ hoặc đổi theo |
| `spc_sheet_get`, `spc_sheet_set`, `spc_sheet_patch` | Đọc, thay, hoặc sửa nhỏ một tab bằng thao tác kiểu JSON Patch (phần tử gọi được theo id) |
| `spc_flow_add_steps`, `spc_flow_connect` | Thêm làn, bước (tự đặt id, hàng, nối tuần tự), mũi tên rẽ nhánh |
| `spc_erd_add_tables`, `spc_erd_relate` | Thêm bảng và cột; cột có `references` tự tạo quan hệ nhiều-một |
| `spc_free_add` | Thêm hình, khối của tab khác (`embed`) và đường nối vào trang vẽ tự do; bỏ trống tọa độ thì tự xếp |
| `spc_free_erd`, `spc_field_note` | Bảng CSDL có quan hệ trường với trường trên trang vẽ tự do; ghi chú cho từng trường |
| `spc_link` | Nối đối tượng với tab khác, địa chỉ web, thư hoặc tệp |
| `spc_find` | Tìm, hoặc tìm và thay, trong cả dự án |
| `spc_note` | Xem, thêm, trả lời, đánh dấu xong nhận xét |
| `spc_validate` | Vẽ thử bằng bộ vẽ thật và soát lỗi nội dung, không cần Chrome |
| `spc_finalize` | Chạy đủ 4 cổng archify (cần Chrome), mọi loại trừ vẽ tự do |
| `spc_export` | HTML (nhiều tab, bấm được liên kết), PDF, Word, Excel, SQL, PNG (PDF, PNG và hình trong Word cần Chrome) |
| `spc_library_list`, `spc_library_save`, `spc_library_use`, `spc_library_organize` | Kho mẫu nhóm cấp 1-2-3 dùng chung với app |
| `spc_open` | Mở dự án trong ứng dụng SPC Flowchart (macOS) |

Loại tab: `flow` (lưu đồ làn dọc), `erd` (bảng CSDL), `free` (vẽ tự do), và chín loại `architecture`, `workflow`, `sequence`, `dataflow`, `lifecycle`, `class`, `tree`, `timeline`, `waterfall` (trong tệp lưu là `kind: "dia"`).

Thao tác sửa nội dung một tab được vẽ thử trước khi lưu; không vẽ được thì bị từ chối và tệp giữ nguyên. Các lệnh gửi cùng lúc được chạy lần lượt. Máy chủ dùng bộ vẽ trong `swimlane-editor.html`, nên phải dựng lại tệp đó sau khi sửa mã nguồn.

## Yêu cầu soạn sẵn

Máy chủ có sẵn sáu mẫu yêu cầu (MCP prompts). Trong Claude Code gõ `/spc-flowchart` rồi chọn: `bieu_do` (vẽ biểu đồ từ số liệu), `trang_tong_hop` (nhiều biểu đồ một trang), `quy_trinh`, `co_so_du_lieu`, `hoc_sach` (dạy ứng dụng từ một quyển sách), `huong_dan` (chỉ cách tự làm trong ứng dụng). Cũng có thể nói bằng lời, ví dụ "vẽ biểu đồ nợ quá hạn theo khách hàng từ bảng này".

## Biểu đồ số liệu

Nguyên tắc chọn và trình bày nằm ở `core/chart-guide.mjs`: mỗi loại có khi nào dùng, khi nào không, cách đọc, và phần soát tự động (số liệu mẫu chưa thay, tỷ lệ không cộng đủ 100%, hình tròn quá nhiều phần, thiếu đơn vị, tiêu đề chưa nói kết luận). Thêm loại biểu đồ mới vào `core/charts.mjs` thì phải thêm mục tương ứng ở đó; test sẽ báo nếu thiếu. `spc_validate` cũng dùng phần soát này.

## Ví dụ

```text
spc_gallery query="thanh toán"
spc_project_create path=~/du-an/ban-hang.spcproj.json sheets=[{gallery:"flow:mua-hang",title:"Mua hàng"},{kind:"flow",title:"Bán hàng"},{kind:"erd",title:"CSDL"}]
spc_flow_add_steps path=... tab="Bán hàng" chain=true steps=[{lane:"Khách",label:"1. Đặt hàng",shape:"terminator"},{lane:"Kinh doanh",label:"2. Còn hàng?",shape:"decision"}]
spc_chart_help goal="khách hàng nào nợ nhiều nhất"
spc_chart path=... charts=[{title:"Hai khách hàng chiếm 71% nợ quá hạn",rows:[["","Nợ quá hạn"],["Khách A",36],["Khách B",25],["Khách C",14],["Khách D",11]],unit:"Triệu đồng",note:"Nguồn: sổ công nợ 131"}]
spc_from_text path=... format=mermaid title="Trạng thái đơn" text="stateDiagram-v2 ..."
spc_edit path=... tab="Mua hàng" items=[{id:"s2",set:{label:"2. So giá"}},{id:"s3>s4",remove:true}]
spc_link path=... links=[{tab:"Bán hàng",id:"s2",to:"Mua hàng"}]
spc_validate path=...
spc_export path=... format=pdf paper=A3
spc_open path=...
```

## Kho mẫu

Kho mẫu là một tệp JSON dùng chung giữa app và MCP: `~/Library/Application Support/SPC Flowchart/library.json` (đổi chỗ bằng biến `SPC_FLOWCHART_LIBRARY`). Lưu mẫu trong app thì MCP thấy ngay, và ngược lại (app đọc lại tệp mỗi lần mở Kho mẫu).

```text
spc_library_save path=... tab=0 name="Chấm công tăng ca" category=["Nhân sự","Chấm công","Tăng ca"]
spc_library_list category=["Nhân sự"]
spc_library_use template="tăng ca" path=~/du-an/moi.spcproj.json
```
