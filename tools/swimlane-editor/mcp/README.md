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
| `spc_guide` | Hướng dẫn rất ngắn từng loại (flow, erd, free, export) |
| `spc_project_create` | Tạo dự án với các tab trống |
| `spc_project_info` | Xem nhanh các tab và số bước, bảng (ít token) |
| `spc_sheet_get`, `spc_sheet_set`, `spc_sheet_patch` | Đọc, thay, hoặc sửa nhỏ một tab bằng thao tác kiểu JSON Patch |
| `spc_flow_add_steps`, `spc_flow_connect` | Thêm làn, bước (tự đặt id, hàng, nối tuần tự), mũi tên rẽ nhánh |
| `spc_erd_add_tables`, `spc_erd_relate` | Thêm bảng và cột; cột có `references` tự tạo quan hệ nhiều-một |
| `spc_free_add` | Thêm hình và đường nối vào trang vẽ tự do |
| `spc_free_erd` | Thêm bảng CSDL có trường và quan hệ trường với trường (1:1, 1:N, N:1, N:N; nét liền, đứt, chấm; mỗi quan hệ tự có màu) vào trang vẽ tự do |
| `spc_field_note` | Ghi ý nghĩa, ai cấp, ví dụ, dùng nối cho trường của bảng trong trang vẽ tự do (hiện khi rê chuột vào trường) |
| `spc_link` | Nối tab với tab: bấm một bước của lưu đồ (hoặc một hình ở tab vẽ tự do) thì mở tab khác, để quy trình này dẫn sang quy trình kia; trang HTML xuất ra cũng bấm được |
| `spc_validate` | Kiểm bằng bộ vẽ archify thật, không cần Chrome |
| `spc_finalize` | Chạy đủ 4 cổng archify (cần Chrome) |
| `spc_export` | HTML (một tệp, nhiều tab) hoặc PDF (chọn tab, khổ giấy, lề, hướng) |
| `spc_library_list`, `spc_library_save`, `spc_library_use`, `spc_library_organize` | Kho mẫu nhóm cấp 1-2-3 dùng chung với app: tìm, lưu tab hoặc dự án thành mẫu, tạo dự án mới hoặc thêm tab từ mẫu, đổi nhóm, xóa mẫu |
| `spc_open` | Mở dự án trong ứng dụng SPC Flowchart (macOS) |

Mọi công cụ ghi đều kiểm bằng archify trước khi lưu; dữ liệu lỗi bị từ chối và tệp giữ nguyên.

## Ví dụ

```text
spc_project_create path=~/du-an/ban-hang.spcproj.json sheets=[{kind:flow,title:"Quy trình"},{kind:erd,title:"CSDL"}]
spc_flow_add_steps path=... tab=0 chain=true steps=[{lane:"Khách",label:"1. Đặt hàng",shape:"terminator"},{lane:"Kinh doanh",label:"2. Còn hàng?",shape:"decision"}]
spc_erd_add_tables path=... tab=1 tables=[{id:"Dim_KH",columns:[{name:"ID_KH",key:"pk"}]},{id:"Fact_Don",columns:[{name:"ID_KH",references:"Dim_KH.ID_KH"}]}]
spc_validate path=...
spc_export path=... format=pdf paper=A3 orientation=landscape
spc_open path=...
```

Tab vẽ tự do chỉ vẽ và xem trong ứng dụng; MCP thêm hình được nhưng không xuất PDF cho tab đó.

## Kho mẫu

Kho mẫu là một tệp JSON dùng chung giữa app và MCP: `~/Library/Application Support/SPC Flowchart/library.json` (đổi chỗ bằng biến `SPC_FLOWCHART_LIBRARY`). Lưu mẫu trong app thì MCP thấy ngay, và ngược lại (app đọc lại tệp mỗi lần mở Kho mẫu).

```text
spc_library_save path=... tab=0 name="Chấm công tăng ca" category=["Nhân sự","Chấm công","Tăng ca"]
spc_library_list category=["Nhân sự"]
spc_library_use template="tăng ca" path=~/du-an/moi.spcproj.json
```
