// Starter documents of the archify diagram types: tree, timeline, architecture, workflow, dataflow, lifecycle, sequence, class, waterfall.
import { architecture, classes, dataflow, lifecycle, sequence, timeline, tree, waterfall, workflow } from './starters-kit.mjs';

const lay = (d, layout) => ({ ...d, layout: { ...d.layout, ...layout } });
// The renderer writes the name of a part above its frame: every part starts lower, so that the name has a line of its own.
function roomy(d) {
  const part = d.messages.map((m) => d.segments.findIndex((s) => m.y >= s.from && m.y <= s.to));
  let y = 184;
  d.messages.forEach((m, i) => { if (i) y += part[i] === part[i - 1] ? 28 : 64; m.y = y; });
  d.segments.forEach((s, k) => {
    const ys = d.messages.filter((m, i) => part[i] === k).map((m) => m.y);
    s.from = ys[0] - 26;
    s.to = ys.at(-1) + 12;
  });
  return d;
}

export const DIAS = {
  'tree/tai-khoan': lay(tree('Hệ thống tài khoản kế toán', 'right', `
Hệ thống tài khoản
  Loại 1. Tài sản ngắn hạn
    111 Tiền mặt
    131 Phải thu của khách hàng
    133 Thuế GTGT được khấu trừ
    152 Nguyên liệu, vật liệu
    156 Hàng hóa
  Loại 2. Tài sản dài hạn
    211 Tài sản cố định hữu hình
    214 Hao mòn tài sản cố định
  Loại 3. Nợ phải trả
    331 Phải trả cho người bán
    333 Thuế và các khoản phải nộp Nhà nước
      3331 Thuế GTGT phải nộp
    334 Phải trả người lao động
  Loại 4. Vốn chủ sở hữu
    411 Vốn đầu tư của chủ sở hữu
    421 Lợi nhuận sau thuế chưa phân phối
  Loại 5. Doanh thu
    511 Doanh thu bán hàng và cung cấp dịch vụ
    515 Doanh thu hoạt động tài chính
  Loại 6. Chi phí sản xuất, kinh doanh
    632 Giá vốn hàng bán
    641 Chi phí bán hàng
    642 Chi phí quản lý doanh nghiệp
  +Loại 7. Thu nhập khác
    711 Thu nhập khác
  +Loại 8. Chi phí khác
    811 Chi phí khác
    821 Chi phí thuế thu nhập doanh nghiệp
  +Loại 9. Xác định kết quả kinh doanh
    911 Xác định kết quả kinh doanh`, { sub: 'Bản rút gọn, thêm tài khoản chi tiết theo nhu cầu của đơn vị' }), { nodeMaxW: 380 }),

  'tree/wbs': tree('Phân chia công việc của dự án phần mềm', 'down', `
Phần mềm quản lý | 200 ngày công
  1. Khảo sát | 15 ngày công
    1.1 Mô tả quy trình | 8 ngày công
    1.2 Chốt phạm vi | 3 ngày công
    1.3 Lập kế hoạch | 4 ngày công
  2. Thiết kế | 35 ngày công
    2.1 Đặc tả yêu cầu | 12 ngày công
    2.2 Mẫu màn hình | 13 ngày công
    2.3 Mô hình dữ liệu | 10 ngày công
  3. Lập trình | 90 ngày công
    3.1 Bán hàng | 25 ngày công
    3.2 Kho hàng | 20 ngày công
    3.3 Kế toán | 30 ngày công
    3.4 Báo cáo | 15 ngày công
  4. Kiểm thử | 30 ngày công
    4.1 Thử chức năng | 12 ngày công
    4.2 Thử tích hợp | 10 ngày công
    4.3 Nghiệm thu | 8 ngày công
  5. Triển khai | 30 ngày công
    5.1 Chuyển dữ liệu | 10 ngày công
    5.2 Đào tạo | 8 ngày công
    5.3 Hỗ trợ ban đầu | 12 ngày công`, { sub: 'Số ngày công là số dự kiến, cộng dồn từ dưới lên' }),

  'tree/thu-muc': lay(tree('Cấu trúc thư mục lưu hồ sơ khách hàng', 'right', `
Khách hàng A | Mã khách hàng, tên viết tắt
  01 Hồ sơ pháp lý
    Đăng ký doanh nghiệp
    Điều lệ, quyết định
    Tài khoản, chữ ký số
  02 Hợp đồng dịch vụ
    Hợp đồng, phụ lục
    Biên bản nghiệm thu
  03 Chứng từ kế toán
    Năm 2027 | Mỗi năm một thư mục
      Hóa đơn mua vào
      Hóa đơn bán ra
      Sao kê ngân hàng
      Tiền lương, bảo hiểm
  04 Hồ sơ thuế
    Năm 2027 | Mỗi năm một thư mục
      Thuế GTGT
      Thuế TNCN
      Thuế TNDN
  05 Sổ sách, báo cáo
    Năm 2027 | Mỗi năm một thư mục
      Sổ kế toán
      Báo cáo tài chính
  06 Trao đổi, bàn giao
    Công văn đến, đi
    Biên bản bàn giao hồ sơ`, { sub: 'Đánh số ở đầu tên để thư mục luôn đúng thứ tự' }), { nodeMaxW: 230 }),

  'tree/bom': tree('Định mức nguyên vật liệu bàn làm việc', 'right', `
Bàn làm việc | 1 cái
  Mặt bàn | 1 tấm
    Ván gỗ công nghiệp | 0,80 m²
    Nẹp viền cạnh | 3,8 m
    Keo dán | 0,15 kg
  Khung chân | 1 bộ
    Thép hộp | 6,5 m
    Sơn tĩnh điện | 0,35 kg
    Đế cao su | 4 cái
  Hộc ba ngăn kéo | 1 hộc
    Ván gỗ công nghiệp | 2,50 m²
    Ray trượt | 3 bộ
    Khóa | 1 cái
  Phụ kiện, bao bì | 1 bộ
    Vít, ốc liên kết | 24 cái
    Thùng các tông | 1 cái
    Tờ hướng dẫn lắp | 1 tờ`, { sub: 'Định mức cho 1 sản phẩm, đã gồm hao hụt' }),

  'tree/dupont': tree('Phân tích ROE theo mô hình DuPont', 'down', `
Lợi nhuận trên vốn chủ (ROE) | 24% = 12% × 2,0
  Lợi nhuận trên tài sản (ROA) | 12% = 8% × 1,5
    Biên lợi nhuận ròng | 8% = 960 / 12.000
      Lợi nhuận sau thuế | 960
        Doanh thu thuần | 12.000
        Trừ giá vốn | 8.400
        Trừ chi phí hoạt động | 2.400
        Trừ thuế thu nhập | 240
      Doanh thu thuần | 12.000
    Vòng quay tài sản | 1,5 = 12.000 / 8.000
      Doanh thu thuần | 12.000
      Tổng tài sản | 8.000
        Tiền, phải thu | 2.600
        Hàng tồn kho | 2.400
        Tài sản cố định | 3.000
  Đòn bẩy tài chính | 2,0 = 8.000 / 4.000
    Tổng tài sản | 8.000
    Vốn chủ sở hữu | 4.000
      Vốn góp | 3.000
      Các quỹ | 200
      Lợi nhuận giữ lại | 800`, { sub: 'Số liệu mẫu, đơn vị tính: triệu đồng; tài sản và vốn là số bình quân' }),

  'tree/okr': tree('Mục tiêu và kết quả then chốt năm 2027', 'down', `
Tăng trưởng có lãi | Mục tiêu công ty
  Mở rộng khách hàng | Phòng kinh doanh
    Hợp đồng mới | Từ 25 lên 40
    Tỷ lệ gia hạn | Từ 82% lên 90%
    Doanh thu dịch vụ | Từ 9 lên 12 tỷ đồng
  Trả hồ sơ đúng hẹn | Phòng dịch vụ
    Thời gian xử lý | Từ 7 xuống 4 ngày
    Hồ sơ đúng hẹn | Từ 88% lên 96%
    Hồ sơ phải làm lại | Từ 6% xuống 2%
  Số liệu đúng, kịp thời | Phòng kế toán
    Thời gian khóa sổ | Từ 10 xuống 5 ngày
    Công nợ đã đối chiếu | Từ 70% lên 95%
    Bút toán phải sửa | Từ 20 xuống 5 mỗi tháng
  Nâng năng lực đội ngũ | Phòng nhân sự
    Giờ đào tạo mỗi người | Từ 12 lên 24 giờ
    Tỷ lệ nghỉ việc | Từ 14% xuống 10%
    Vị trí có người kế cận | Từ 3 lên 8`, { sub: 'Mỗi kết quả then chốt ghi mức hiện tại và mức cần đạt' }),

  'tree/van-de': lay(tree('Cây phân tích vấn đề lợi nhuận gộp giảm', 'right', `
Vì sao lợi nhuận gộp giảm?
  Doanh thu có giảm không?
    Số lượng bán giảm? | Báo cáo bán hàng theo mặt hàng
    Giá bán giảm? | Bảng giá, chính sách chiết khấu
    Hàng bán trả lại tăng? | Sổ theo dõi hàng trả lại
  Cơ cấu hàng bán có đổi không?
    Tỷ trọng hàng lãi thấp tăng? | Doanh thu theo nhóm hàng
    Tỷ trọng kênh lãi thấp tăng? | Doanh thu theo kênh bán
  Giá vốn có tăng không?
    Giá mua tăng? | Đơn đặt hàng, hóa đơn mua vào
    Chi phí vận chuyển tăng? | Hợp đồng, bảng kê vận chuyển
    Hao hụt tăng? | Biên bản kiểm kê kho
  Số liệu có đúng kỳ không?
    Doanh thu ghi thiếu? | Hóa đơn so với phiếu xuất kho
    Giá vốn ghi thừa? | Sổ kho so với sổ cái
    Có điều chỉnh sau khóa sổ? | Nhật ký bút toán điều chỉnh`, { sub: 'Dòng phụ là tài liệu dùng để kiểm tra từng câu hỏi' }), { nodeMaxW: 270 }),

  'tree/trang-web': tree('Cấu trúc trang web công ty dịch vụ', 'down', `
Trang chủ | /
  Giới thiệu | /gioi-thieu
    Về công ty | /ve-cong-ty
    Đội ngũ | /doi-ngu
    Tuyển dụng | /tuyen-dung
  Dịch vụ | /dich-vu
    Kế toán trọn gói | /ke-toan
    Khai thuế | /khai-thue
    Thành lập doanh nghiệp | /thanh-lap
    Tư vấn quản trị | /tu-van-quan-tri
  Kiến thức | /kien-thuc
    Bài viết | /bai-viet
    Biểu mẫu tải về | /bieu-mau
    Câu hỏi thường gặp | /hoi-dap
  Liên hệ | /lien-he
    Gửi yêu cầu | /gui-yeu-cau
    Đặt lịch hẹn | /dat-lich
    Văn phòng, bản đồ | /ban-do`, { sub: 'Dòng phụ là đường dẫn của trang' }),

  'tree/menu': tree('Cây menu phần mềm kế toán', 'right', `
Phần mềm kế toán
  Tiền và ngân hàng
    Phiếu thu, phiếu chi
    Thu, chi ngân hàng
    Sổ quỹ
  Mua hàng
    Hóa đơn mua vào
    Công nợ phải trả
  Bán hàng
    Hóa đơn bán ra
      Lập hóa đơn
      Điều chỉnh, thay thế
      Tra cứu hóa đơn
    Công nợ phải thu
  Kho
    Phiếu nhập, xuất
    Kiểm kê
  Tài sản cố định
    Ghi tăng, ghi giảm
    Tính khấu hao
  Tổng hợp
    Bút toán khác
    Kết chuyển cuối kỳ
    Khóa sổ
  Báo cáo
    Sổ cái, sổ chi tiết
    Báo cáo tài chính
  +Hệ thống
    Danh mục
    Phân quyền
    Sao lưu dữ liệu`, { sub: 'Phân hệ, chức năng, màn hình' }),

  'timeline/viec-thue': lay(timeline('Kế hoạch công việc thuế trong năm', ['Thuế GTGT', 'Thuế TNCN', 'Thuế TNDN', 'Báo cáo tài chính'], [
    ['2027-01-18', 'Tờ khai quý IV/2026', 0, 'action', 'Đối chiếu hóa đơn điện tử với sổ trước khi lập tờ khai.'],
    ['2027-04-19', 'Tờ khai quý I', 0, 'action'],
    ['2027-07-19', 'Tờ khai quý II', 0, 'action'],
    ['2027-10-18', 'Tờ khai quý III', 0, 'action'],
    ['2027-01-20', 'Tờ khai quý IV/2026', 1, 'action'],
    ['2027-02-24', 'Quyết toán năm', 1, 'action', 'Thu giấy ủy quyền quyết toán của người lao động.'],
    ['2027-04-21', 'Tờ khai quý I', 1, 'action'],
    ['2027-07-21', 'Tờ khai quý II', 1, 'action'],
    ['2027-10-20', 'Tờ khai quý III', 1, 'action'],
    ['2027-01-22', 'Tạm nộp quý IV/2026', 2, 'action'],
    ['2027-03-15', 'Quyết toán năm', 2, 'action', 'Soát chi phí không được trừ và chuyển lỗ.'],
    ['2027-04-23', 'Tạm nộp quý I', 2, 'action'],
    ['2027-07-23', 'Tạm nộp quý II', 2, 'action'],
    ['2027-10-22', 'Tạm nộp quý III', 2, 'action'],
    ['2027-01-15', 'Đối chiếu số dư', 3, 'action', 'Kiểm kê quỹ, kho, tài sản cố định và đối chiếu công nợ.'],
    ['2027-02-19', 'Chốt số liệu năm', 3, 'action'],
    ['2027-03-17', 'Nộp báo cáo năm', 3, 'action'],
    ['2027-07-15', 'Soát xét giữa năm', 3, 'action'],
    ['2027-12-20', 'Chuẩn bị khóa sổ', 3, 'action'],
  ], { sub: 'Ngày trong mẫu là ngày kế hoạch, sửa theo đơn vị' }), { width: 1040, breaks: 'none' }),

  'timeline/cot-moc': timeline('Kế hoạch theo cột mốc dự án', ['Quản lý dự án', 'Kỹ thuật', 'Người dùng'], [
    ['2027-02-15', 'Ký hợp đồng', 0, 'default'],
    ['2027-02-22', 'Họp khởi động', 0, 'default'],
    ['2027-04-23', 'Duyệt thiết kế', 0, 'default'],
    ['2027-08-20', 'Nghiệm thu', 0, 'default'],
    ['2027-09-15', 'Thanh lý hợp đồng', 0, 'default'],
    ['2027-03-19', 'Xong khảo sát', 1, 'default'],
    ['2027-04-14', 'Xong thiết kế', 1, 'default'],
    ['2027-05-28', 'Xong cài đặt', 1, 'default'],
    ['2027-06-25', 'Nạp số dư', 1, 'default'],
    ['2027-05-14', 'Duyệt mẫu biểu', 2, 'default'],
    ['2027-06-16', 'Đào tạo', 2, 'default'],
    ['2027-07-01', 'Vận hành chính thức', 2, 'default'],
  ], { sub: 'Ngày trong mẫu là ngày kế hoạch của dự án' }),

  'timeline/lich-su': timeline('Quá trình hình thành doanh nghiệp', [], [
    ['2012-03-15', 'Thành lập công ty', undefined, 'default', 'Công ty A bắt đầu với một cửa hàng và sáu nhân viên.'],
    ['2014-06-16', 'Mở cửa hàng thứ hai', undefined, 'default', 'Thuê thêm kho riêng.'],
    ['2016-09-15', 'Thêm ngành sản xuất', undefined, 'change', 'Mở xưởng đầu tiên, từ thương mại sang sản xuất và thương mại.'],
    ['2018-04-16', 'Chuyển đổi loại hình', undefined, 'change', 'Từ công ty trách nhiệm hữu hạn sang công ty cổ phần.'],
    ['2020-03-16', 'Mở chi nhánh', undefined, 'default', 'Chi nhánh miền Nam.'],
    ['2022-05-20', 'Bắt đầu xuất khẩu', undefined, 'default', 'Giao lô hàng xuất khẩu đầu tiên.'],
    ['2024-01-15', 'Số hóa sổ sách', undefined, 'default', 'Dùng phần mềm quản trị cho toàn công ty.'],
    ['2026-07-15', 'Lập công ty con', undefined, 'change', 'Tách mảng phân phối thành công ty riêng.'],
    ['2027-09-15', 'Mở nhà máy mới', undefined, 'default', 'Ngày kế hoạch.'],
  ], { sub: 'Các mốc chính từ khi thành lập, mốc năm 2027 là kế hoạch' }),

  'architecture/tap-doan': architecture('Cấu trúc sở hữu tập đoàn', 4, [
    ['codong', 'external', 'Cổ đông sáng lập | Nhóm cá nhân', 0, 0],
    ['nhadautu', 'external', 'Nhà đầu tư khác | Tổ chức, cá nhân', 0, 2],
    ['me', 'frontend', 'Công ty mẹ | Công ty A', 1, 1],
    ['sx', 'backend', 'Công ty sản xuất | Lợi ích 100%', 2, 0],
    ['pp', 'backend', 'Công ty phân phối | Lợi ích 75%', 2, 1],
    ['vt', 'backend', 'Công ty vận tải | Lợi ích 60%', 2, 2],
    ['lk', 'cloud', 'Công ty liên kết | Lợi ích 30%', 2, 3],
    ['bb', 'backend', 'Công ty bao bì | Lợi ích 70%', 3, 0],
    ['bl', 'backend', 'Công ty bán lẻ | Lợi ích 60%', 3, 1],
  ], [
    ['codong', 'me', '65%', undefined, { fromSide: 'bottom', toSide: 'top' }],
    ['nhadautu', 'me', '35%', undefined, { fromSide: 'bottom', toSide: 'top' }],
    ['me', 'sx', '100%', undefined, { fromSide: 'bottom', toSide: 'top' }],
    ['me', 'pp', '75%', undefined, { fromSide: 'bottom', toSide: 'top', labelDx: -21, labelDy: 72 }],
    ['me', 'vt', '60%', undefined, { fromSide: 'bottom', toSide: 'top' }],
    ['me', 'lk', '30%', 'dashed', { fromSide: 'right', toSide: 'top' }],
    ['sx', 'bb', '70%'],
    ['pp', 'bl', '80%'],
  ], { sub: 'Số trên đường nối là tỷ lệ sở hữu, nét đứt là công ty liên kết', legend: { external: 'Cổ đông', frontend: 'Công ty mẹ', backend: 'Công ty con', cloud: 'Công ty liên kết' }, areas: [['Hợp nhất báo cáo tài chính', ['me', 'sx', 'pp', 'vt', 'bb', 'bl']]], layout: { gapX: 60, gapY: 80 } }),

  'architecture/lien-ket': architecture('Giao dịch giữa các bên liên kết', 3, [
    ['me', 'frontend', 'Công ty mẹ | Quản lý, cấp vốn', 0, 1],
    ['sx', 'backend', 'Công ty sản xuất | Bên bán thành phẩm', 1, 0],
    ['pp', 'backend', 'Công ty phân phối | Mua để bán lại', 1, 2],
    ['bds', 'cloud', 'Công ty cho thuê | Nhà xưởng, kho', 2, 0],
    ['dl', 'external', 'Khách độc lập | Không liên kết', 2, 1],
    ['vt', 'cloud', 'Công ty vận tải | Bên vận chuyển', 2, 2],
  ], [
    ['me', 'sx', 'Cho vay'],
    ['me', 'pp', 'Dịch vụ quản lý', undefined, { fromSide: 'right', toSide: 'top' }],
    ['sx', 'pp', 'Bán thành phẩm', 'emphasis'],
    ['sx', 'dl', 'Bán thành phẩm', 'dashed'],
    ['bds', 'sx', 'Cho thuê xưởng', undefined, { labelDy: -9 }],
    ['vt', 'pp', 'Vận chuyển', undefined, { labelDy: -9 }],
  ], { sub: 'Mũi tên chỉ bên nhận, nét đứt là giao dịch với bên độc lập để so sánh giá', legend: { frontend: 'Công ty mẹ', backend: 'Công ty con', cloud: 'Công ty cùng chủ sở hữu', external: 'Bên độc lập' }, layout: { gapX: 110, gapY: 80 } }),

  'architecture/tich-hop': architecture('Tích hợp phần mềm của doanh nghiệp', 3, [
    ['ban', 'frontend', 'Bán hàng | Đơn hàng', 0, 0],
    ['kho', 'frontend', 'Quản lý kho | Vật tư, hàng hóa', 1, 0],
    ['luong', 'frontend', 'Tiền lương | Bảng chấm công', 2, 0],
    ['ky', 'security', 'Chữ ký số | Ký từ xa', 0, 1],
    ['kt', 'backend', 'Kế toán | Sổ sách, công nợ', 1, 1],
    ['bc', 'database', 'Báo cáo quản trị | Hằng ngày', 2, 1],
    ['hd', 'external', 'Hóa đơn điện tử | Nhà cung cấp', 0, 2],
    ['nh', 'external', 'Ngân hàng | Trực tuyến', 1, 2],
    ['thue', 'external', 'Cơ quan thuế | Cổng điện tử', 2, 2],
  ], [
    ['ban', 'kt', 'Doanh thu'],
    ['kho', 'kt', 'Nhập, xuất', undefined, { labelDx: -38 }],
    ['luong', 'kt', 'Bảng lương'],
    ['ky', 'hd', 'Ký số', 'security'],
    ['kt', 'hd', 'Hóa đơn', undefined, { fromSide: 'top', toSide: 'bottom' }],
    ['kt', 'nh', 'Lệnh chi', undefined, { fromSide: 'right', toSide: 'left' }],
    ['nh', 'kt', 'Sao kê', undefined, { fromSide: 'left', toSide: 'right' }],
    ['kt', 'thue', 'Tờ khai'],
    ['kt', 'bc', 'Số liệu'],
    ['hd', 'thue', 'Dữ liệu hóa đơn', undefined, { fromSide: 'right', toSide: 'right', labelDx: 0, labelDy: -72 }],
  ], { sub: 'Tên trên đường nối là dữ liệu được chuyển', legend: { frontend: 'Nghiệp vụ', backend: 'Kế toán', database: 'Báo cáo', external: 'Bên ngoài', security: 'Chữ ký số' }, layout: { gapX: 140, gapY: 80 } }),

  'architecture/ung-dung-web': architecture('Kiến trúc ứng dụng web', 4, [
    ['nd', 'external', 'Người dùng | Trình duyệt', 1, 0],
    ['web', 'frontend', 'Giao diện web | Trang tĩnh', 1, 1],
    ['dn', 'security', 'Đăng nhập | Phân quyền', 0, 2],
    ['tk', 'database', 'Kho tài khoản | Vai trò, mật khẩu', 0, 3],
    ['api', 'backend', 'Dịch vụ chính | Nghiệp vụ', 1, 2],
    ['csdl', 'database', 'Cơ sở dữ liệu | Giao dịch', 1, 3],
    ['tep', 'cloud', 'Lưu trữ tệp | Tệp đính kèm', 2, 1],
    ['bn', 'backend', 'Xử lý nền | Báo cáo, gửi thư', 2, 2],
    ['thu', 'external', 'Dịch vụ thư | Bên ngoài', 2, 3],
  ], [
    ['nd', 'web', 'Mở trang'],
    ['web', 'dn', 'Xác thực', 'security', { fromSide: 'top', toSide: 'left' }],
    ['dn', 'tk', 'Tra quyền', 'security'],
    ['web', 'api', 'Gọi dịch vụ', 'emphasis'],
    ['api', 'csdl', 'Đọc, ghi'],
    ['api', 'bn', 'Giao việc', 'dashed'],
    ['bn', 'tep', 'Lưu tệp'],
    ['bn', 'thu', 'Gửi thư'],
  ], { sub: 'Nét đứt là bước xác thực và việc giao cho xử lý nền', legend: { external: 'Bên ngoài', frontend: 'Giao diện', backend: 'Dịch vụ xử lý', database: 'Dữ liệu', security: 'Bảo mật', cloud: 'Lưu trữ' }, layout: { gapX: 90, gapY: 60 } }),

  'architecture/tin-cay': architecture('Ranh giới tin cậy của hệ thống', 4, [
    ['nv', 'external', 'Nhân viên từ xa | Máy tính cá nhân', 0, 0],
    ['kh', 'external', 'Khách hàng | Trình duyệt', 1, 0],
    ['vpn', 'security', 'Cổng truy cập | Mạng riêng ảo', 0, 1],
    ['tl', 'security', 'Tường lửa web | Lọc truy cập', 1, 1],
    ['kt', 'backend', 'Phần mềm kế toán | Chỉ dùng nội bộ', 0, 2],
    ['ct', 'backend', 'Cổng khách hàng | Tra cứu hóa đơn', 1, 2],
    ['db', 'database', 'Cơ sở dữ liệu | Mã hóa khi lưu', 0, 3],
    ['sl', 'database', 'Bản sao lưu | Không cho sửa, xóa', 1, 3],
  ], [
    ['nv', 'vpn', 'Mã xác thực', 'security'],
    ['kh', 'tl', 'Mã hóa'],
    ['vpn', 'kt', 'Theo quyền'],
    ['tl', 'ct', 'Đã lọc'],
    ['kt', 'db', 'Đọc, ghi'],
    ['ct', 'db', 'Chỉ đọc'],
    ['db', 'sl', 'Sao lưu', 'dashed'],
  ], { sub: 'Mỗi khung là một vùng, đường nối qua khung phải được kiểm soát', legend: { external: 'Bên ngoài', security: 'Lớp bảo vệ', backend: 'Ứng dụng', database: 'Dữ liệu' }, areas: [['Vùng đệm', ['vpn', 'tl'], 'security-group'], ['Vùng ứng dụng', ['kt', 'ct'], 'security-group'], ['Vùng dữ liệu', ['db', 'sl'], 'security-group']], layout: { gapX: 130, gapY: 70 } }),

  'workflow/thu-tuc': workflow('Thủ tục nộp hồ sơ tại cơ quan nhà nước', ['Người nộp hồ sơ', 'Bộ phận một cửa', 'Phòng chuyên môn', 'Lãnh đạo cơ quan'], [
    ['nop', 0, 0, 'external', 'Nộp bộ hồ sơ | Theo danh mục'],
    ['tiep', 1, 1, 'frontend', 'Nhận bộ hồ sơ | Kiểm tra giấy tờ'],
    ['bosung', 0, 2, 'external', 'Bổ sung hồ sơ | Theo phiếu báo'],
    ['tham', 2, 3, 'backend', 'Xem xét hồ sơ | Thẩm định nội dung'],
    ['trinh', 2, 4, 'backend', 'Lập tờ trình | Dự thảo kết quả'],
    ['ky', 3, 4, 'security', 'Duyệt kết quả | Ký số, đóng dấu'],
    ['tra', 1, 5, 'frontend', 'Trả kết quả | Theo giấy hẹn'],
    ['nhan', 0, 5, 'external', 'Nhận kết quả | Ký nhận'],
  ], [
    ['nop', 'tiep', 'Hồ sơ'],
    ['tiep', 'bosung', 'Thiếu', 'dashed', { role: 'branch' }],
    ['bosung', 'tiep', 'Nộp lại', 'dashed', { role: 'return' }],
    ['tiep', 'tham', 'Đủ'],
    ['tham', 'trinh', 'Đạt'],
    ['tham', 'bosung', 'Chưa đạt', 'dashed', { role: 'branch' }],
    ['trinh', 'ky', 'Trình ký'],
    ['ky', 'tra', 'Kết quả'],
    ['tra', 'nhan', 'Trả'],
  ], ['nop', 'tiep', 'tham', 'trinh', 'ky', 'tra', 'nhan'], { sub: 'Mỗi hàng ngang là một bên, công việc đi từ trái sang phải', legend: { external: 'Người nộp', frontend: 'Bộ phận một cửa', backend: 'Phòng chuyên môn', security: 'Người ký' } }),

  'workflow/phat-trien': workflow('Quy trình phát triển và phát hành phần mềm', ['Quản lý sản phẩm', 'Lập trình', 'Kiểm thử', 'Vận hành'], [
    ['yc', 0, 0, 'frontend', 'Ghi yêu cầu | Kèm tiêu chí'],
    ['uu', 0, 1, 'frontend', 'Xếp ưu tiên | Theo đợt'],
    ['lt', 1, 1, 'backend', 'Viết mã nguồn | Theo từng việc'],
    ['soat', 1, 2, 'backend', 'Soát mã nguồn | Người khác xem'],
    ['kt', 2, 3, 'security', 'Chạy kiểm thử | Theo kịch bản'],
    ['duyet', 0, 4, 'frontend', 'Duyệt bản mới | Theo tiêu chí'],
    ['ph', 3, 4, 'cloud', 'Cài bản mới | Có bản quay lui'],
    ['td', 3, 5, 'cloud', 'Theo dõi lỗi | Sau phát hành'],
  ], [
    ['yc', 'uu'],
    ['uu', 'lt', 'Chọn việc'],
    ['lt', 'soat'],
    ['soat', 'kt', 'Đạt'],
    ['soat', 'lt', 'Cần sửa', 'dashed', { role: 'return' }],
    ['kt', 'lt', 'Có lỗi', 'dashed', { role: 'return' }],
    ['kt', 'duyet', 'Đạt'],
    ['duyet', 'ph', 'Cho phát hành'],
    ['ph', 'td'],
  ], ['yc', 'uu', 'lt', 'soat', 'kt', 'duyet', 'ph', 'td'], { sub: 'Từ yêu cầu đến khi theo dõi sau phát hành', legend: { frontend: 'Quản lý sản phẩm', backend: 'Lập trình', security: 'Kiểm thử', cloud: 'Vận hành' } }),

  'dataflow/ghi-so': dataflow('Trình tự ghi sổ theo hình thức nhật ký chung', ['Chứng từ', 'Nhật ký, sổ chi tiết', 'Sổ tổng hợp', 'Kiểm tra số liệu', 'Báo cáo'], [
    ['ct', 0, 0, 'external', 'Chứng từ kế toán | Đã kiểm tra'],
    ['nkc', 1, 0, 'backend', 'Sổ nhật ký chung | Theo thời gian'],
    ['sct', 1, 1, 'backend', 'Sổ, thẻ chi tiết | Theo đối tượng'],
    ['sc', 2, 0, 'database', 'Sổ cái | Theo tài khoản'],
    ['thct', 2, 1, 'database', 'Bảng tổng hợp chi tiết | Từ sổ, thẻ chi tiết'],
    ['cdps', 3, 0, 'security', 'Bảng cân đối số phát sinh | Tổng Nợ bằng tổng Có'],
    ['bctc', 4, 0, 'frontend', 'Báo cáo tài chính | Cuối kỳ'],
  ], [
    ['ct', 'nkc', 'Hằng ngày', 'emphasis'],
    ['ct', 'sct', 'Hằng ngày', 'emphasis'],
    ['nkc', 'sc', 'Hằng ngày', 'emphasis'],
    ['sct', 'thct', 'Cuối tháng'],
    ['sc', 'cdps', 'Cuối tháng'],
    ['sc', 'thct', 'Đối chiếu', 'dashed'],
    ['thct', 'sc', 'Đối chiếu', 'dashed'],
    ['cdps', 'bctc', 'Cuối kỳ'],
    ['thct', 'bctc', 'Cuối kỳ'],
  ], { sub: 'Chiều mũi tên là chiều ghi sổ', legend: { emphasis: 'Ghi hằng ngày', default: 'Ghi cuối tháng, cuối kỳ', dashed: 'Đối chiếu, kiểm tra', database: 'Sổ tổng hợp' } }),

  'dataflow/bao-cao': dataflow('Nguồn dữ liệu của báo cáo quản trị', ['Phần mềm nguồn', 'Làm sạch', 'Kho dữ liệu', 'Báo cáo'], [
    ['ban', 0, 0, 'external', 'Bán hàng | Đơn hàng, hóa đơn'],
    ['kt', 0, 1, 'external', 'Kế toán | Sổ cái, sổ công nợ'],
    ['kho', 0, 2, 'external', 'Kho hàng | Phiếu nhập, xuất'],
    ['lam', 1, 1, 'backend', 'Làm sạch dữ liệu | Hằng đêm'],
    ['dw', 2, 1, 'database', 'Kho dữ liệu | Theo ngày, hàng, khách'],
    ['dt', 3, 0, 'frontend', 'Doanh thu | Theo kênh, vùng'],
    ['cn', 3, 1, 'frontend', 'Công nợ | Theo tuổi nợ'],
    ['tk', 3, 2, 'frontend', 'Tồn kho | Theo mặt hàng'],
  ], [
    ['ban', 'lam', 'Đơn hàng'],
    ['kt', 'lam', 'Số dư'],
    ['kho', 'lam', 'Nhập, xuất'],
    ['lam', 'dw', 'Dữ liệu sạch', 'emphasis'],
    ['dw', 'dt', 'Số bán'],
    ['dw', 'cn', 'Dư nợ', undefined, { labelDx: 26 }],
    ['dw', 'tk', 'Số tồn'],
  ], { sub: 'Dữ liệu đi từ phần mềm nào vào báo cáo nào', legend: { default: 'Luồng dữ liệu', emphasis: 'Dữ liệu đã làm sạch', database: 'Kho dữ liệu' } }),

  'dataflow/kiem-toan': dataflow('Dấu vết từ báo cáo về chứng từ', ['Báo cáo', 'Bảng cân đối phát sinh', 'Sổ cái', 'Sổ chi tiết', 'Chứng từ'], [
    ['bc', 0, 1, 'frontend', 'Phải thu | Của khách hàng'],
    ['cd', 1, 1, 'security', 'Số dư TK 131 | Cuối kỳ'],
    ['sc', 2, 1, 'database', 'Sổ cái TK 131 | Phát sinh, số dư'],
    ['kha', 3, 0, 'backend', 'Khách hàng A | Sổ chi tiết'],
    ['khb', 3, 2, 'backend', 'Khách hàng B | Sổ chi tiết'],
    ['hd', 4, 0, 'external', 'Hóa đơn bán ra | Phiếu xuất kho'],
    ['nh', 4, 2, 'external', 'Giấy báo Có | Sao kê ngân hàng'],
  ], [
    ['bc', 'cd', 'Lấy từ'],
    ['cd', 'sc', 'Lấy từ'],
    ['sc', 'kha', 'Chi tiết'],
    ['sc', 'khb', 'Chi tiết'],
    ['kha', 'hd', 'Ghi theo'],
    ['khb', 'nh', 'Ghi theo'],
  ], { sub: 'Đi ngược từ số trên báo cáo về chứng từ gốc', legend: { default: 'Số liệu lấy từ', database: 'Sổ cái' } }),

  'lifecycle/hoa-don': lifecycle('Vòng đời hóa đơn điện tử', ['nhap', 'ky', 'ma', 'giao', 'so'], [
    ['nhap', 'start', 'Lập nháp | Chưa có số'],
    ['ky', 'active', 'Đã ký số | Có số hóa đơn'],
    ['ma', 'waiting', 'Chờ cấp mã | Đã gửi cơ quan thuế'],
    ['giao', 'active', 'Đã giao | Người mua đã nhận'],
    ['so', 'success', 'Đã ghi sổ | Vào sổ và tờ khai'],
    ['loi', 'failure', 'Bị từ chối | Sai định dạng'],
    ['dc', 'decision', 'Có sai sót | Điều chỉnh, thay thế'],
  ], [
    ['nhap', 'ky', 'Ký số'],
    ['ky', 'ma', 'Gửi'],
    ['ma', 'giao', 'Có mã'],
    ['giao', 'so', 'Hạch toán'],
    ['ma', 'loi', 'Từ chối', 'security'],
    ['loi', 'nhap', 'Lập lại', 'dashed'],
    ['giao', 'dc', 'Phát hiện sai', 'security'],
    ['dc', 'ma', 'Gửi hóa đơn mới', 'dashed'],
  ], { sub: 'Trạng thái và thao tác chuyển trạng thái', legend: { start: 'Bắt đầu', active: 'Đang xử lý', waiting: 'Đang chờ', decision: 'Cần xử lý', success: 'Hoàn tất', failure: 'Không đạt' } }),

  'lifecycle/hop-dong': lifecycle('Trạng thái của hợp đồng', ['thao', 'soat', 'ky', 'hl', 'tl'], [
    ['thao', 'start', 'Soạn thảo | Dự thảo nội bộ'],
    ['soat', 'waiting', 'Đang soát xét | Pháp chế, kế toán'],
    ['ky', 'waiting', 'Chờ ký | Hai bên'],
    ['hl', 'active', 'Đang thực hiện | Theo tiến độ'],
    ['tl', 'success', 'Đã thanh lý | Hết nghĩa vụ'],
    ['td', 'waiting', 'Tạm dừng | Theo thỏa thuận'],
    ['cd', 'failure', 'Chấm dứt sớm | Trước thời hạn'],
  ], [
    ['thao', 'soat', 'Gửi soát'],
    ['soat', 'ky', 'Đồng ý'],
    ['soat', 'thao', 'Yêu cầu sửa', 'dashed'],
    ['ky', 'hl', 'Ký xong'],
    ['hl', 'tl', 'Nghiệm thu'],
    ['hl', 'td', 'Dừng', 'dashed'],
    ['td', 'hl', 'Tiếp tục'],
    ['hl', 'cd', 'Vi phạm', 'security'],
  ], { sub: 'Từ dự thảo đến thanh lý', legend: { start: 'Bắt đầu', active: 'Đang thực hiện', waiting: 'Đang chờ', success: 'Hoàn tất', failure: 'Kết thúc sớm' } }),

  'lifecycle/don-hang': lifecycle('Trạng thái của đơn hàng', ['moi', 'xn', 'cb', 'giao', 'xong'], [
    ['moi', 'start', 'Mới tạo | Chưa xác nhận'],
    ['xn', 'active', 'Đã xác nhận | Đã giữ hàng'],
    ['cb', 'active', 'Chuẩn bị hàng | Kho soạn, đóng gói'],
    ['giao', 'active', 'Đang giao | Đơn vị vận chuyển'],
    ['xong', 'success', 'Hoàn tất | Đã thu tiền'],
    ['huy', 'failure', 'Đã hủy | Ghi rõ lý do'],
    ['tra', 'decision', 'Trả hàng | Chờ kiểm tra'],
  ], [
    ['moi', 'xn', 'Xác nhận'],
    ['xn', 'cb', 'Lệnh xuất'],
    ['cb', 'giao', 'Xuất kho'],
    ['giao', 'xong', 'Nhận đủ'],
    ['moi', 'huy', 'Hết hàng', 'security'],
    ['xn', 'huy', 'Khách hủy', 'security'],
    ['giao', 'tra', 'Không nhận', 'security'],
    ['tra', 'cb', 'Giao lại', 'dashed'],
    ['tra', 'huy', 'Nhập lại kho', 'security'],
  ], { sub: 'Các trạng thái và điều kiện chuyển', legend: { start: 'Bắt đầu', active: 'Đang xử lý', decision: 'Cần xử lý', success: 'Hoàn tất', failure: 'Đã hủy' } }),

  'sequence/duyet-chi': roomy(sequence('Trình tự duyệt chi', [
    ['nd', 'frontend', 'Người đề nghị'],
    ['tbp', 'backend', 'Trưởng bộ phận'],
    ['kt', 'backend', 'Kế toán'],
    ['gd', 'security', 'Giám đốc'],
    ['nh', 'external', 'Ngân hàng'],
  ], [
    ['nd', 'tbp', 'Gửi đề nghị kèm chứng từ'],
    ['tbp', 'kt', 'Xác nhận nhu cầu chi'],
    ['kt', 'nd', 'Yêu cầu bổ sung chứng từ', 'dashed'],
    ['nd', 'kt', 'Nộp chứng từ bổ sung'],
    ['kt', 'gd', 'Trình duyệt chi'],
    ['gd', 'kt', 'Duyệt', 'return'],
    ['kt', 'nh', 'Lập lệnh chuyển tiền'],
    ['nh', 'gd', 'Yêu cầu xác nhận lệnh', 'security'],
    ['gd', 'nh', 'Ký số lệnh chuyển tiền', 'security'],
    ['nh', 'kt', 'Báo Nợ', 'return'],
    ['kt', 'nd', 'Thông báo đã chi', 'return'],
  ], { sub: 'Ai gửi gì cho ai, theo thứ tự thời gian', legend: { default: 'Gửi, trình', dashed: 'Nếu thiếu chứng từ', security: 'Xác nhận bằng chữ ký số', return: 'Trả lời' }, parts: [[1, 4, 'Kiểm tra'], [5, 6, 'Phê duyệt'], [7, 11, 'Thanh toán']] })),

  'sequence/dang-nhap': roomy(sequence('Đăng nhập có mã xác thực', [
    ['nd', 'external', 'Người dùng'],
    ['web', 'frontend', 'Ứng dụng'],
    ['xt', 'security', 'Máy chủ xác thực'],
    ['db', 'database', 'Cơ sở dữ liệu'],
    ['tn', 'messagebus', 'Dịch vụ gửi mã'],
  ], [
    ['nd', 'web', 'Nhập tên và mật khẩu'],
    ['web', 'xt', 'Gửi yêu cầu đăng nhập'],
    ['xt', 'db', 'Tra tài khoản'],
    ['db', 'xt', 'Thông tin tài khoản', 'return'],
    ['xt', 'tn', 'Yêu cầu gửi mã', 'security'],
    ['tn', 'nd', 'Gửi mã dùng một lần', 'security'],
    ['xt', 'web', 'Yêu cầu nhập mã', 'return'],
    ['nd', 'web', 'Nhập mã'],
    ['web', 'xt', 'Kiểm tra mã'],
    ['xt', 'db', 'Ghi nhật ký đăng nhập'],
    ['xt', 'web', 'Cấp phiên làm việc', 'return'],
    ['web', 'nd', 'Mở trang chính', 'return'],
  ], { sub: 'Hai bước: mật khẩu, sau đó là mã dùng một lần', legend: { default: 'Yêu cầu', security: 'Gửi mã xác thực', return: 'Trả lời' }, parts: [[1, 4, 'Mật khẩu'], [5, 9, 'Mã xác thực'], [10, 12, 'Vào hệ thống']] })),

  'class/ban-hang': classes('Mô hình lớp đơn hàng và thanh toán', [
    ['kh', 'class', 'KhachHang', 0, 0, ['- maKhach: chuỗi', '- ten: chuỗi', '- hanMucNo: số'], ['+ congNo(): số']],
    ['dh', 'class', 'DonHang', 0, 1, ['- soDon: chuỗi', '- ngayLap: ngày', '- trangThai: chuỗi'], ['+ tongTien(): số', '+ huy(lyDo): đúng/sai']],
    ['tt', 'abstract', 'ThanhToan', 0, 2.5, ['- ngayThu: ngày', '- soTien: số'], ['+ xacNhan(): đúng/sai']],
    ['ct', 'class', 'DongDonHang', 1, 1, ['- soLuong: số', '- donGia: số'], ['+ thanhTien(): số']],
    ['sp', 'class', 'SanPham', 1, 0, ['- maHang: chuỗi', '- ten: chuỗi', '- tonKho: số']],
    ['tm', 'class', 'TienMat', 1, 2, ['- soPhieuThu: chuỗi']],
    ['ck', 'class', 'ChuyenKhoan', 1, 3, ['- maGiaoDich: chuỗi', '- nganHang: chuỗi']],
  ], [
    ['kh', 'dh', 'association', 'đặt 0..*'],
    ['dh', 'ct', 'composition', 'gồm 1..*'],
    ['ct', 'sp', 'association', 'của 1'],
    ['dh', 'tt', 'association', 'được trả bằng 0..*'],
    ['tm', 'tt', 'inheritance'],
    ['ck', 'tt', 'inheritance'],
  ], { sub: 'Số trên đường nối là số đối tượng của lớp được nối tới', legend: { association: 'Liên kết', inheritance: 'Kế thừa', composition: 'Bao gồm' } }),

  'waterfall/bao-cao': waterfall('Thời gian chạy báo cáo tổng hợp', 's', [
    ['bc', 'Chạy báo cáo tháng', 0, 42, undefined, 'Báo cáo'],
    ['doc', 'Đọc dữ liệu nguồn', 1, 17, 'bc', 'Cơ sở dữ liệu'],
    ['nk', 'Đọc sổ nhật ký', 1, 13, 'doc', 'Cơ sở dữ liệu'],
    ['dm', 'Đọc danh mục', 13, 17, 'doc', 'Cơ sở dữ liệu'],
    ['tt', 'Tính toán', 17, 31, 'bc', 'Xử lý'],
    ['dc', 'Tính số dư', 17, 25, 'tt', 'Xử lý'],
    ['px', 'Phân bổ chi phí', 25, 31, 'tt', 'Xử lý'],
    ['xuat', 'Lập bảng, biểu đồ', 31, 38, 'bc', 'Báo cáo'],
    ['gui', 'Lưu tệp, gửi thư', 38, 41, 'bc', 'Gửi thư'],
  ], { sub: 'Số liệu mẫu của một lần chạy, đơn vị tính: giây' }),
};
