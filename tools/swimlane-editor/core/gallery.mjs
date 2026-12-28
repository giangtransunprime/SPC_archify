// The catalogue behind "Tạo sơ đồ mới" and the MCP tool that lists kinds of diagram: about 150 entries in nine families.
// galleryDoc(id, ctx) turns an entry into {kind, data, title}, ready to become a tab.
import { SMART, smartShape } from './smart.mjs';
import { CHART, CHART_CATS, chartShape } from './charts.mjs';
import { plain } from './text.mjs';
import { blankFree } from './free.mjs';
import { ERDS, FLOWS } from './starters-flow.mjs';
import { DIAS } from './starters-dia.mjs';
import { FREES as FREE_A } from './starters-free-a.mjs';
import { FREES as FREE_B } from './starters-free-b.mjs';

export const GALLERY_FAMS = { qt: 'Quy trình, lưu đồ', kt: 'Kế toán, thuế, kiểm soát', tc: 'Tổ chức, phân cấp', kh: 'Kế hoạch, thời gian', cl: 'Chiến lược, phân tích', bd: 'Biểu đồ số liệu', ht: 'Phần mềm, dữ liệu, hệ thống', kn: 'Khái niệm, trình bày', kg: 'Giao diện, mặt bằng, kỹ thuật' };
const text = (t) => ({ text: t }), rows = (t) => ({ rows: t.trim().split('\n').map((l) => l.split('|').map((c) => c.trim())) });
/* Other sample data for charts and self-building diagrams: name after the slash in "smart:cycle/ke-toan" */
const DATA = {
  'taccounts/ket-chuyen': rows(`1 | 511 | 911 | 2.870.000.000 | Kết chuyển doanh thu bán hàng
    2 | 515 | 911 | 12.000.000 | Kết chuyển doanh thu tài chính
    3 | 711 | 911 | 30.000.000 | Kết chuyển thu nhập khác
    4 | 911 | 632 | 1.980.000.000 | Kết chuyển giá vốn hàng bán
    5 | 911 | 641 | 310.000.000 | Kết chuyển chi phí bán hàng
    6 | 911 | 642 | 262.000.000 | Kết chuyển chi phí quản lý
    7 | 911 | 821 | 72.000.000 | Kết chuyển chi phí thuế thu nhập doanh nghiệp
    8 | 911 | 421 | 288.000.000 | Kết chuyển lãi`),
  'taccounts/gia-thanh': rows(`1 | 621 | 152 | 420.000.000 | Xuất nguyên vật liệu
    2 | 622 | 334 | 180.000.000 | Tiền lương công nhân sản xuất
    3 | 627 | 214 | 60.000.000 | Khấu hao máy móc
    4 | 154 | 621 | 420.000.000 | Kết chuyển nguyên vật liệu
    5 | 154 | 622 | 180.000.000 | Kết chuyển nhân công
    6 | 154 | 627 | 60.000.000 | Kết chuyển chi phí sản xuất chung
    7 | 155 | 154 | 660.000.000 | Nhập kho thành phẩm`),
  'cycle/ke-toan': text('Lập chứng từ\n  Hóa đơn, phiếu thu, phiếu chi\nGhi nhật ký\n  Theo thứ tự thời gian\nChuyển sổ cái\n  Theo từng tài khoản\nLập bảng cân đối\n  Đối chiếu phát sinh Nợ, Có\nĐiều chỉnh\n  Trích trước, phân bổ\nLập báo cáo\n  Báo cáo tài chính\nKhóa sổ\n  Kết chuyển, chuyển số dư'),
  'chevrons/du-an': text('Khởi động\n  Mục tiêu, phạm vi, nhân sự\nKhảo sát\n  Quy trình, dữ liệu hiện có\nThiết kế\n  Giải pháp, mẫu biểu\nTriển khai\n  Cài đặt, nhập số dư, đào tạo\nNghiệm thu\n  Biên bản, bàn giao'),
  'gantt/quyet-toan': rows(`Chuẩn bị | | | | |
    Thu thập hợp đồng, hóa đơn còn thiếu | 04/01/2027 | 15/01/2027 | 100 | Kế toán viên |
    Đối chiếu ngân hàng, công nợ | 11/01/2027 | 22/01/2027 | 60 | Kế toán viên | 2
    Kiểm kê quỹ, hàng tồn kho | 18/01/2027 | 22/01/2027 | 50 | Thủ kho |
    Lập báo cáo | | | | |
    Bút toán điều chỉnh, kết chuyển | 25/01/2027 | 29/01/2027 | 0 | Kế toán trưởng | 4
    Lập báo cáo tài chính | 01/02/2027 | 12/02/2027 | 0 | Kế toán trưởng | 6
    Soát xét nội bộ | 15/02/2027 | 19/02/2027 | 0 | Người soát xét | 7
    Ký và nộp | 26/02/2027 | mốc | | Giám đốc | 8`),
  'table/phan-quyen': rows(`Chức năng | Kế toán viên | Kế toán trưởng | Giám đốc | Quản trị
    Lập chứng từ | Có | Có | Không | Không
    Duyệt chứng từ | Không | Có | Có | Không
    Khóa sổ | Không | Có | Không | Không
    Xem báo cáo | Theo phần hành | Toàn bộ | Toàn bộ | Không
    Tạo tài khoản người dùng | Không | Không | Không | Có`),
  'cards/nang-luc': text('Quản trị\n  Kế hoạch, ngân sách, báo cáo\nBán hàng\n  Báo giá, hợp đồng, công nợ\nMua hàng\n  Nhà cung cấp, đơn hàng\nKho\n  Nhập, xuất, kiểm kê\nKế toán\n  Sổ sách, thuế, lương\nNhân sự\n  Tuyển dụng, đào tạo, chấm công'),
  'column/ngan-sach': rows(`| Ngân sách | Thực hiện
    Quý I | 2.000 | 2.120
    Quý II | 2.250 | 2.310
    Quý III | 2.500 | 2.480
    Quý IV | 2.750 | 2.870`),
  'stack/tuoi-no': rows(`| Chưa đến hạn | Quá hạn 1 đến 30 ngày | Quá hạn 31 đến 90 ngày | Quá hạn trên 90 ngày
    Khách hàng A | 420 | 60 | 0 | 0
    Khách hàng B | 310 | 90 | 45 | 0
    Khách hàng C | 180 | 40 | 70 | 35
    Khách hàng D | 90 | 0 | 20 | 80`),
  'combo/dong-tien': rows(`| Chênh lệch thu chi | Số dư cuối tháng
    Tháng 1 | 180 | 980
    Tháng 2 | -120 | 860
    Tháng 3 | 240 | 1.100
    Tháng 4 | 90 | 1.190
    Tháng 5 | -160 | 1.030
    Tháng 6 | 310 | 1.340`),
  'line/con-lai': rows(`| Kế hoạch còn lại | Thực tế còn lại
    Tuần 1 | 60 | 60
    Tuần 2 | 48 | 54
    Tuần 3 | 36 | 41
    Tuần 4 | 24 | 27
    Tuần 5 | 12 | 13
    Tuần 6 | 0 | 0`),
};
const TITLE = { 'column/ngan-sach': 'Ngân sách và thực hiện', 'stack/tuoi-no': 'Tuổi nợ phải thu theo khách hàng', 'combo/dong-tien': 'Dự báo dòng tiền sáu tháng', 'line/con-lai': 'Khối lượng công việc còn lại' };
const FREES = { ...FREE_A, ...FREE_B };

/* id | name | what it is for | extra words for the search (without accents, English names). The part before ":" says how it is made:
   flow, erd, dia = a tab of that kind; free = shapes on a drawing page; smart, chart = one object built from data on a drawing page. */
const CATALOGUE = {
  qt: `flow:duyet-chi | Phê duyệt đề nghị thanh toán | Lưu đồ làn dọc có cột thời gian và biểu mẫu, đủ nhánh duyệt và trả lại. | swimlane approval phe duyet nhieu cap
    flow:mua-hang | Quy trình mua hàng | Từ đề nghị mua, chọn nhà cung cấp, nhận hàng đến thanh toán. | purchase swimlane procurement
    flow:ban-hang | Quy trình bán hàng và thu tiền | Từ báo giá, đơn hàng, giao hàng, xuất hóa đơn đến thu tiền. | sales order to cash swimlane
    flow:tiep-nhan | Tiếp nhận và xử lý hồ sơ khách hàng | Dùng cho dịch vụ kế toán, tư vấn: nhận, kiểm tra, xử lý, bàn giao hồ sơ. | service case swimlane ho so
    flow:tuyen-dung | Tuyển dụng nhân sự | Từ nhu cầu tuyển đến thử việc và ký hợp đồng. | recruitment hr swimlane
    flow:khieu-nai | Xử lý khiếu nại của khách hàng | Có làn riêng cho trường hợp ngoại lệ, chuyển cấp. | complaint exception swimlane
    free:luu-do | Lưu đồ cơ bản | Bắt đầu, xử lý, quyết định, chứng từ, kết thúc, đi tự do không chia làn. | flowchart basic so do khoi thuat toan
    free:bpmn | Quy trình theo ký hiệu BPMN | Sự kiện, công việc, cổng rẽ nhánh và luồng thông điệp giữa hai bên. | bpmn 2.0 pool gateway event
    dia:workflow/thu-tuc | Quy trình làn ngang | Các bên xếp theo hàng ngang, công việc đi từ trái sang phải. | horizontal swimlane workflow thu tuc
    free:ban-do-quy-trinh | Bản đồ quy trình tổng thể | Nhóm quy trình quản lý, cốt lõi và hỗ trợ trên một trang. | process landscape map level 0
    smart:sipoc | SIPOC | Nhà cung cấp, đầu vào, quy trình, đầu ra, khách hàng trên một bảng. | six sigma supplier input
    free:rua | Sơ đồ rùa của quy trình | Đầu vào, đầu ra, nguồn lực, con người, phương pháp, chỉ tiêu của một quy trình. | turtle diagram iso 9001
    free:vsm | Sơ đồ dòng giá trị | Công đoạn, tồn kho, thời gian chờ và thời gian tạo giá trị. | value stream mapping vsm lean
    free:epc | Chuỗi quy trình theo sự kiện | Sự kiện và chức năng xen kẽ, có phép nối và, hoặc. | epc event driven process chain aris sap
    free:idef0 | Mô hình chức năng IDEF0 | Mỗi khối có đầu vào, kiểm soát, đầu ra và cơ chế. | idef0 function model
    free:dich-vu | Bản thiết kế dịch vụ | Việc khách làm, việc nhân viên làm trước và sau quầy, hệ thống hỗ trợ. | service blueprint
    smart:stepsv | Hướng dẫn theo từng bước | Các bước đánh số từ trên xuống, mỗi bước kèm mô tả. | sop step list huong dan cong viec
    smart:chevrons | Chuỗi giai đoạn | Các giai đoạn nối tiếp nhau từ trái sang phải. | chevron process phase giai doan
    smart:dtree | Cây quyết định | Trả lời lần lượt từng câu hỏi để ra kết luận. | decision tree`,
  kt: `smart:taccounts | Sơ đồ chữ T từ bút toán | Nhập các bút toán, máy tự dựng tài khoản chữ T và đường đối ứng. | t account so do tai khoan hach toan
    smart:taccounts/ket-chuyen | Kết chuyển xác định kết quả kinh doanh | Kết chuyển doanh thu, chi phí qua tài khoản 911 sang 421. | closing entries t account 911 421
    smart:taccounts/gia-thanh | Tập hợp chi phí tính giá thành | Từ 621, 622, 627 sang 154 và 155. | costing t account 154
    smart:cycle/ke-toan | Chu trình kế toán | Bảy bước từ chứng từ đến khóa sổ, lặp lại mỗi kỳ. | accounting cycle vong
    flow:chung-tu | Luân chuyển chứng từ kế toán | Chứng từ đi qua bộ phận nào, mấy liên, lưu ở đâu. | document flow swimlane
    flow:kiem-soat | Quy trình có điểm rủi ro và kiểm soát | Mỗi bước ghi rủi ro và thủ tục kiểm soát tương ứng. | internal control risk swimlane kiem toan noi bo
    flow:khoa-so | Khóa sổ cuối tháng | Thứ tự đối chiếu, phân bổ, kết chuyển và khóa kỳ. | month end closing swimlane
    flow:to-khai | Lập và nộp tờ khai thuế | Từ thu thập hóa đơn, đối chiếu đến ký số, nộp và lưu. | tax return swimlane
    flow:luong | Tính và trả lương | Từ bảng chấm công đến chi lương và hạch toán. | payroll swimlane
    flow:kiem-ke | Kiểm kê hàng tồn kho | Từ kế hoạch kiểm kê đến xử lý chênh lệch. | stocktake inventory swimlane
    dia:dataflow/ghi-so | Trình tự ghi sổ kế toán | Chứng từ, sổ chi tiết, sổ cái, bảng cân đối và báo cáo. | nhat ky chung so cai data flow
    dia:dataflow/kiem-toan | Dấu vết từ báo cáo về chứng từ | Số liệu trên báo cáo lấy từ sổ nào, chứng từ nào. | audit trail kiem toan
    dia:tree/tai-khoan | Cây hệ thống tài khoản | Tài khoản theo loại, cấp 1 và cấp 2, thu gọn được từng nhánh. | chart of accounts tree
    dia:lifecycle/hoa-don | Vòng đời hóa đơn điện tử | Các trạng thái của hóa đơn và thao tác chuyển trạng thái. | state invoice hoa don dien tu
    dia:timeline/viec-thue | Kế hoạch công việc thuế trong năm | Việc theo từng loại thuế trên trục thời gian. | tax calendar timeline lich
    smart:gantt/quyet-toan | Kế hoạch quyết toán năm | Biểu đồ Gantt các việc chuẩn bị, lập và nộp báo cáo. | gantt year end
    dia:architecture/tap-doan | Cấu trúc sở hữu tập đoàn | Công ty mẹ, công ty con, tỷ lệ sở hữu và phạm vi hợp nhất. | group ownership structure cong ty me con
    dia:architecture/lien-ket | Giao dịch giữa các bên liên kết | Loại giao dịch giữa các công ty có quan hệ liên kết. | related party transfer pricing
    dia:tree/dupont | Cây phân tích DuPont | Tách ROE thành biên lợi nhuận, vòng quay và đòn bẩy. | dupont roe ratio tree
    dia:tree/bom | Định mức nguyên vật liệu | Thành phẩm tách thành bán thành phẩm và vật tư. | bill of materials bom gia thanh
    smart:risk | Ma trận rủi ro 5 x 5 | Xếp rủi ro theo khả năng xảy ra và mức ảnh hưởng. | risk matrix heat map
    smart:rcm | Ma trận rủi ro và kiểm soát | Mục tiêu, rủi ro, thủ tục kiểm soát, người thực hiện. | risk control matrix rcm
    smart:sod | Ma trận phân nhiệm | Chức năng nào không được giao cho cùng một người. | segregation of duties sod
    erd:ke-toan | Bảng dữ liệu phần mềm kế toán | Tài khoản, đối tượng, chứng từ, bút toán, kỳ kế toán. | erd database accounting
    chart:column/ngan-sach | Ngân sách và thực hiện | So sánh kế hoạch với số thực hiện theo quý. | budget actual cot
    chart:stack/tuoi-no | Tuổi nợ phải thu | Nợ theo khách hàng, chia theo số ngày quá hạn. | aging receivable cong no
    chart:combo/dong-tien | Dự báo dòng tiền | Chênh lệch thu chi và số dư cuối tháng. | cash flow forecast
    free:phieu-thu | Mẫu phiếu thu | Mẫu in một chứng từ, sửa được từng ô. | form voucher bieu mau receipt`,
  tc: `smart:orgtree | Sơ đồ tổ chức | Gõ danh sách lùi dòng, máy tự xếp các cấp. | org chart organisation co cau
    smart:hier | Cây phân cấp | Phân chia một nội dung thành các cấp nhỏ hơn. | hierarchy tree
    smart:raci | Ma trận RACI | Ai thực hiện, ai chịu trách nhiệm, ai được hỏi, ai được báo. | raci responsibility trach nhiem
    smart:table/phan-quyen | Bảng phân quyền | Chức năng của phần mềm và quyền của từng vai trò. | permission matrix role
    smart:cards/nang-luc | Bản đồ năng lực hoạt động | Các mảng hoạt động chính của doanh nghiệp trên một trang. | capability map
    dia:tree/wbs | Phân chia công việc dự án | Dự án tách thành hạng mục và gói công việc. | wbs work breakdown structure
    dia:tree/okr | Cây mục tiêu và kết quả then chốt | Mục tiêu công ty, bộ phận và kết quả đo được. | okr objective key results kpi
    dia:tree/thu-muc | Cấu trúc thư mục hồ sơ | Cách chia thư mục lưu hồ sơ khách hàng. | folder tree
    free:gia-pha | Sơ đồ phả hệ | Quan hệ gia đình ba đời, dùng khi xác định thừa kế, người liên quan. | genogram family tree
    erd:nhan-su | Bảng dữ liệu nhân sự và chấm công | Phòng ban, nhân viên, hợp đồng, ca làm, chấm công. | erd database hr`,
  kh: `smart:gantt | Biểu đồ Gantt | Công việc, thời gian, tiến độ và phụ thuộc giữa các việc. | gantt schedule tien do
    smart:chevrons/du-an | Các giai đoạn dự án | Năm giai đoạn từ khởi động đến nghiệm thu. | project phases
    free:mot-trang | Kế hoạch dự án một trang | Mục tiêu, giai đoạn, tiến độ, phân công và rủi ro. | one page project plan
    smart:roadmap | Lộ trình | Việc theo từng nhóm và từng kỳ. | roadmap
    smart:timeline | Dòng thời gian ngang | Các mốc đặt xen kẽ trên và dưới trục. | timeline milestone
    dia:timeline/cot-moc | Kế hoạch theo cột mốc | Mốc theo đúng khoảng cách ngày, chia làn theo nhóm. | milestone timeline
    dia:timeline/lich-su | Quá trình hình thành | Các mốc lịch sử của doanh nghiệp qua nhiều năm. | history company timeline
    smart:pert | Sơ đồ mạng công việc | Tính thời gian sớm nhất, muộn nhất và đường găng. | pert cpm critical path duong gang
    smart:calendar | Lịch tháng | Lịch một tháng có ghi việc theo ngày. | calendar month
    smart:kanban | Bảng Kanban | Việc theo cột cần làm, đang làm, chờ, đã xong. | kanban board agile
    smart:shift | Lịch phân ca | Nhân viên theo ngày trong tuần và ca làm. | shift roster ca lam viec
    chart:line/con-lai | Khối lượng công việc còn lại | Việc còn lại theo tuần so với kế hoạch. | burndown agile scrum`,
  cl: `smart:swot | SWOT | Điểm mạnh, điểm yếu, cơ hội, thách thức. | swot
    smart:pestel | PESTEL | Sáu nhóm yếu tố của môi trường bên ngoài. | pestel macro
    smart:forces | Năm áp lực cạnh tranh | Đối thủ, khách hàng, nhà cung cấp, sản phẩm thay thế, người mới. | porter five forces
    smart:bmc | Mô hình kinh doanh | Chín ô của Business Model Canvas. | business model canvas bmc
    smart:lean | Lean Canvas | Chín ô cho sản phẩm hoặc dịch vụ mới. | lean canvas startup
    smart:valuechain | Chuỗi giá trị | Hoạt động chính và hoạt động hỗ trợ. | porter value chain
    smart:bsc | Thẻ điểm cân bằng | Bốn góc độ tài chính, khách hàng, quy trình, học hỏi. | balanced scorecard bsc strategy map
    smart:ansoff | Ma trận Ansoff | Bốn hướng tăng trưởng theo sản phẩm và thị trường. | ansoff growth
    smart:bcg | Ma trận BCG | Xếp sản phẩm theo tăng trưởng và thị phần. | bcg growth share portfolio
    smart:m2x2 | Ma trận 2 x 2 | Hai tiêu chí, bốn ô, tự đặt tên. | matrix quadrant eisenhower
    smart:prio | Ma trận ưu tiên | Xếp việc theo lợi ích và công sức. | impact effort priority
    smart:stake | Bản đồ bên liên quan | Xếp các bên theo ảnh hưởng và mức quan tâm. | stakeholder map
    smart:decide | Ma trận quyết định có trọng số | Chấm điểm các phương án, máy tính tổng. | weighted decision matrix lua chon
    smart:proscons | Ưu và nhược điểm | Hai cột đối chiếu để cân nhắc. | pros cons
    smart:forcefield | Phân tích trường lực | Lực thúc đẩy và lực cản trở một thay đổi. | force field lewin
    smart:fishbone | Xương cá tìm nguyên nhân | Nguyên nhân của một vấn đề chia theo nhóm. | ishikawa fishbone cause effect
    smart:whys | Năm lần hỏi vì sao | Đi từ biểu hiện đến nguyên nhân gốc. | 5 whys root cause
    dia:tree/van-de | Cây phân tích vấn đề | Tách một câu hỏi lớn thành các câu hỏi nhỏ. | issue tree mece logic tree
    free:khoang-cach | Phân tích khoảng cách | Hiện trạng, mục tiêu và việc cần làm ở giữa. | gap analysis
    free:7s | Mô hình 7S | Bảy yếu tố của tổ chức gắn với nhau. | mckinsey 7s
    smart:journey | Hành trình khách hàng | Giai đoạn, điểm chạm, cảm xúc và việc cần cải thiện. | customer journey map
    smart:empathy | Bản đồ thấu cảm | Khách hàng nghĩ, nghe, thấy, nói và làm gì. | empathy map`,
  bd: '',
  ht: `erd:ban-hang | Bảng dữ liệu bán hàng | Khách hàng, sản phẩm, đơn hàng, chi tiết đơn, thanh toán. | erd database csdl sql
    erd:sao | Mô hình sao Dim - Fact | Bảng sự kiện ở giữa, bảng danh mục xung quanh, dùng cho Power BI. | star schema power bi dim fact kho du lieu data warehouse
    dia:architecture/tich-hop | Tích hợp phần mềm của doanh nghiệp | Kế toán, bán hàng, kho, hóa đơn, ngân hàng trao đổi dữ liệu gì. | system integration architecture
    dia:architecture/ung-dung-web | Kiến trúc ứng dụng web | Giao diện, dịch vụ, cơ sở dữ liệu, dịch vụ bên ngoài. | web application architecture cloud
    dia:architecture/tin-cay | Ranh giới tin cậy | Vùng mạng, lớp bảo vệ và luồng đi qua ranh giới. | trust boundary security threat model
    free:c4 | Mô hình C4 | Người dùng, hệ thống, khối chứa và hệ thống bên ngoài. | c4 model container
    free:mang | Sơ đồ mạng văn phòng | Bộ định tuyến, tường lửa, máy chủ, máy trạm, máy in. | network lan
    free:trien-khai | Sơ đồ triển khai | Phần mềm nào chạy trên máy nào. | uml deployment
    free:thanh-phan | Sơ đồ thành phần | Các thành phần phần mềm và giao diện giữa chúng. | uml component
    dia:class/ban-hang | Sơ đồ lớp | Lớp, thuộc tính, phương thức và quan hệ. | uml class diagram
    free:ca-su-dung | Ca sử dụng | Người dùng làm được việc gì trên hệ thống. | uml use case actor
    free:hoat-dong | Sơ đồ hoạt động | Luồng hoạt động có rẽ nhánh và chạy song song. | uml activity fork join
    dia:sequence/dang-nhap | Trình tự đăng nhập | Thông điệp qua lại giữa người dùng và các hệ thống theo thời gian. | uml sequence login otp
    dia:sequence/duyet-chi | Trình tự duyệt chi | Ai gửi gì cho ai, theo thứ tự thời gian. | sequence diagram approval
    dia:lifecycle/don-hang | Trạng thái của đơn hàng | Các trạng thái và điều kiện chuyển. | state machine order trang thai
    dia:lifecycle/hop-dong | Trạng thái của hợp đồng | Từ dự thảo đến thanh lý. | state contract lifecycle
    free:dfd | Sơ đồ luồng dữ liệu DFD | Tác nhân ngoài, xử lý, kho dữ liệu và luồng dữ liệu. | dfd data flow diagram
    dia:dataflow/bao-cao | Nguồn dữ liệu của báo cáo quản trị | Dữ liệu đi từ phần mềm nào vào báo cáo nào. | etl pipeline power bi lineage
    dia:workflow/phat-trien | Phát triển và phát hành phần mềm | Yêu cầu, lập trình, kiểm thử, phát hành. | ci cd devops release
    dia:waterfall/bao-cao | Thời gian chạy từng công đoạn | Công đoạn nào của hệ thống chiếm nhiều thời gian. | trace waterfall latency span
    dia:tree/trang-web | Sơ đồ trang web | Trang chủ, mục và trang con. | sitemap website
    dia:tree/menu | Cây menu phần mềm | Phân hệ, chức năng, màn hình. | menu tree function decomposition`,
  kn: `smart:mindmap | Sơ đồ tư duy | Một chủ đề, nhiều nhánh, gõ danh sách lùi dòng là thành. | mind map y tuong brainstorm
    free:khai-niem | Bản đồ khái niệm | Các khái niệm nối với nhau bằng cụm từ chỉ quan hệ. | concept map
    smart:pyramid | Kim tự tháp | Các tầng từ nền tảng lên đỉnh. | pyramid
    smart:onion | Lớp đồng tâm | Lõi ở giữa, các lớp bao quanh. | onion concentric
    smart:stairs | Bậc thang phát triển | Các mức trưởng thành từ thấp đến cao. | maturity staircase
    smart:cycle | Vòng tuần hoàn | Các bước lặp lại theo vòng. | cycle pdca loop
    smart:venn | Biểu đồ Venn | Hai hoặc ba nhóm và phần chung. | venn overlap
    smart:compare | Bảng so sánh | Nhiều phương án, nhiều tiêu chí, có dấu đạt và không đạt. | comparison table
    smart:table | Bảng | Bảng kẻ ô, dán được từ Excel. | table grid excel
    smart:cards | Lưới thẻ nội dung | Mỗi ý một thẻ, xếp thành lưới. | cards grid
    free:truoc-sau | Trước và sau | Hai trạng thái đặt cạnh nhau, mũi tên ở giữa. | before after chuyen doi
    free:anh-chu-giai | Ảnh có chú giải | Ảnh màn hình, số thứ tự và danh sách giải thích. | annotated screenshot callout
    free:phan-canh | Bảng phân cảnh | Khung hình và lời thuyết minh của video hướng dẫn. | storyboard
    free:bao-cao | Trang báo cáo điều hành | Dải chỉ số và các biểu đồ trên một trang. | dashboard kpi`,
  kg: `free:giao-dien-web | Khung giao diện trang web | Bố cục một màn hình quản lý, chưa cần màu sắc. | wireframe web ui mockup
    free:giao-dien-dt | Khung giao diện điện thoại | Ba màn hình của một ứng dụng. | wireframe mobile app
    free:man-hinh | Luồng màn hình | Người dùng đi từ màn hình này sang màn hình khác thế nào. | user flow screen flow
    free:mat-bang | Mặt bằng văn phòng | Phòng, cửa, bàn ghế theo tỷ lệ. | floor plan office
    free:kho | Bố trí kho hàng | Kệ, lối đi, khu nhận và khu xuất hàng. | warehouse layout
    smart:seating | Sơ đồ chỗ ngồi | Lớp học, hội trường, gõ danh sách tên là thành. | seating chart
    free:so-do-khoi | Sơ đồ khối hệ thống | Khối, tín hiệu và vòng phản hồi. | block diagram control feedback
    free:cong-logic | Mạch cổng logic | Cổng VÀ, HOẶC, ĐẢO nối thành mạch. | logic gate digital
    free:mach-dien | Mạch điện cơ bản | Nguồn, công tắc, điện trở, đèn. | electrical circuit`,
};
const CHART_ABOUT = { column: 'So sánh số liệu giữa các kỳ hoặc các nhóm.', bar: 'So sánh khi tên nhóm dài hoặc nhiều dòng.', stack: 'Tổng và các phần tạo nên tổng.', barstack: 'Các phần của tổng, tên nhóm dài.', combo: 'Hai chỉ tiêu liên quan trên cùng trục thời gian.', mirror: 'Hai phía đối nhau, ví dụ thu và chi, nam và nữ.', line: 'Biến động theo thời gian.', area: 'Biến động và quy mô theo thời gian.', areastack: 'Cơ cấu thay đổi theo thời gian.', candle: 'Giá mở, cao, thấp, đóng theo phiên.', control: 'Theo dõi quá trình có vượt giới hạn hay không.', stack100: 'Tỷ trọng từng phần qua các kỳ.', bar100: 'Tỷ trọng từng phần giữa các nhóm.', pie: 'Cơ cấu của một tổng, ít phần.', donut: 'Cơ cấu của một tổng, số tổng ghi ở giữa.', segment: 'Cơ cấu trên một thanh, gọn trong báo cáo.', treemap: 'Cơ cấu khi có nhiều khoản mục.', waterfall: 'Các khoản tăng giảm từ số đầu đến số cuối.', pareto: 'Khoản nào chiếm phần lớn, tỷ trọng cộng dồn.', funnel: 'Số còn lại qua từng bước.', dumbbell: 'Chênh lệch giữa hai thời điểm.', scatter: 'Quan hệ giữa hai chỉ tiêu.', bubble: 'Ba chỉ tiêu trên một hình.', radar: 'So sánh nhiều tiêu chí cùng thang điểm.', heatmap: 'Mức cao thấp của bảng số bằng màu.', sankey: 'Dòng tiền, dòng hàng chia đi đâu.', histogram: 'Số đo phân bố ở khoảng nào.', box: 'Độ phân tán của nhiều nhóm số đo.', kpi: 'Vài con số chính kèm mức thay đổi.', gauge: 'Mức đạt được trên thang đo.', bullet: 'Thực hiện so với kế hoạch và các mức đánh giá.', breakeven: 'Sản lượng để doanh thu bù đủ chi phí.' };
const CHART_KEYS = { column: 'bar chart cot', bar: 'horizontal bar', stack: 'stacked column', barstack: 'stacked bar', combo: 'combo cot duong', mirror: 'tornado population pyramid butterfly', line: 'line duong xu huong', area: 'area mien', areastack: 'stacked area', candle: 'candlestick chung khoan co phieu', control: 'control chart spc shewhart', stack100: '100% stacked', bar100: '100% stacked bar', pie: 'pie tron', donut: 'doughnut', segment: 'segment ty trong', treemap: 'treemap', waterfall: 'waterfall chart bridge loi nhuan cau', pareto: '80 20', funnel: 'pheu ban hang', dumbbell: 'dot plot before after', scatter: 'xy phan tan', bubble: 'bubble', radar: 'spider mang nhen', heatmap: 'heat map', sankey: 'flow dong tien', histogram: 'distribution phan phoi', box: 'whisker', kpi: 'scorecard chi so', gauge: 'speedometer', bullet: 'target', breakeven: 'cvp hoa von' };
CATALOGUE.bd = Object.values(CHART).sort((a, b) => Object.keys(CHART_CATS).indexOf(a.cat) - Object.keys(CHART_CATS).indexOf(b.cat)).map((k) => `chart:${k.id} | ${k.name} | ${CHART_ABOUT[k.id] || ''} | ${CHART_KEYS[k.id] || ''} ${CHART_CATS[k.cat]}`).join('\n');

export const GALLERY = Object.entries(CATALOGUE).flatMap(([fam, list]) => list.trim().split('\n').map((l) => { const [id, name, about, keys] = l.split('|').map((x) => x.trim()); return { id, name, about, fam, by: id.split(':')[0], find: ' ' + plain([name, about, keys, GALLERY_FAMS[fam], fam === 'bd' ? 'bieu do chart' : 'so do diagram', SMART[id.split(/[:/]/)[1]]?.keys].join(' ')).replace(/[^\p{L}\p{N}%]+/gu, ' ') }; }));
export const galleryEntry = (id) => GALLERY.find((g) => g.id === id);
export function gallerySearch(text, more = []) {   // every word must start a word of the entry; matches in the name come first. more: further entries {name, find} to rank along
  const flat = (t) => ' ' + plain(t).replace(/[^\p{L}\p{N}%]+/gu, ' ').trim(), q = flat(text); if (q === ' ') return [...more, ...GALLERY]; const words = q.trim().split(' ').map((w) => ' ' + w);
  const said = text.trim().toLowerCase(), rank = (g) => { const n = flat(g.name); return !words.every((w) => g.find.includes(w)) ? 9 : g.name.toLowerCase().includes(said) ? 0 : n.startsWith(q) ? .5 : n.includes(q) ? 1 : 3 - words.filter((w) => n.includes(w)).length / words.length; };
  return [...more, ...GALLERY].map((g) => [g, rank(g)]).filter((r) => r[1] < 9).sort((a, b) => a[1] - b[1]).map((r) => r[0]);
}

/* One object built from data, ready to be put on a page (entries smart: and chart:). */
export function galleryShape(id, cx = 0, cy = 0) {
  const [, by, key] = /^(smart|chart):(.+)$/.exec(id) || []; if (!by) return null; const gen = key.split('/')[0], o = DATA[key] ? { data: DATA[key], text: TITLE[key] } : {};
  return by === 'smart' ? smartShape(gen, cx, cy, o) : chartShape(gen, cx, cy, o);
}
/* An entry as the content of a new tab: {kind, data, title}. */
export function galleryDoc(id) {
  const g = galleryEntry(id); if (!g) throw new Error('Không có mẫu "' + id + '" trong danh mục.'); const key = id.slice(g.by.length + 1), set = { flow: FLOWS, erd: ERDS, dia: DIAS, free: FREES }[g.by];
  if (set) { const v = set[key]; if (!v) throw new Error('Mẫu "' + g.name + '" chưa có nội dung.'); const data = structuredClone(typeof v === 'function' ? v() : v); return { kind: g.by, data, title: g.name }; }
  const data = blankFree(g.name), s = galleryShape(id); data.pages[0].shapes.push({ ...s, id: 'n1', ly: 'L1', x: 40, y: 40 }); return { kind: 'free', data, title: g.name };
}
