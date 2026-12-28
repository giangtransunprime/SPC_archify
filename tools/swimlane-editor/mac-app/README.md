# SPC Flowchart (ứng dụng macOS)

Vỏ gốc Swift quanh `swimlane-editor.html`: cửa sổ WKWebView, hộp thoại hệ thống cho `alert`, `confirm`, `prompt`,
hộp lưu khi tải tệp, hộp mở tệp, hộp in PDF cho trang archify, thanh menu có phím tắt, và mở tệp JSON từ Finder.

```bash
node tools/swimlane-editor/build.mjs                 # tạo swimlane-editor.html
tools/swimlane-editor/mac-app/build.sh               # dựng build/SPC Flowchart.app
tools/swimlane-editor/mac-app/build.sh --install     # dựng, cài vào /Applications (thay bản cũ), xóa bản trong build/
tools/swimlane-editor/mac-app/build.sh --zip         # thêm build/SPC-Flowchart-<phiên bản>.zip, xóa zip cũ
```

Chỉ cần công cụ dòng lệnh của Swift (không cần Xcode) và Pillow để vẽ biểu tượng. Ứng dụng ký ad-hoc, nhắm arm64.
Bundle id `local.sunprime.spcflowchart`. Tệp `skill/spc_flowchart2/SKILL.md` là skill `/spc_flowchart2`; chép thư mục đó vào
`~/.claude/skills/` để dùng.
