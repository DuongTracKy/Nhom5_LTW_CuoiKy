# Nhom5_LTW_CuoiKy

1 Project giả lập website đặt vé xem phim!
Sử dụng ThemovieDB API và Rest API.
Phim rất hoài niệm từ xưa tới nay

## Chạy bản mô phỏng tại máy

Dùng Node.js 22 hoặc 24, npm và MongoDB cục bộ. Từ thư mục gốc chạy
`npm ci --prefix server` và `npm ci --prefix client`. Trong `server/.env`,
điền các biến theo `server/.env.example`. Chỉ dùng database thử nghiệm.
Tạo lịch theo mục **Khởi tạo lịch chiếu thử nghiệm** bên dưới trước khi mở API.
Vé được xác nhận ngay khi đặt thành công, không cần thanh toán.

| Vai trò | Cách dùng trên database thử nghiệm |
| --- | --- |
| Khách | Mở `/phim`, tìm phim, lọc ngày và xem lịch. Không cần tài khoản. |
| Thành viên | Tại `/dang-ky`, tạo tài khoản như `viewer@example.test` với mật khẩu riêng từ 6 ký tự. |
| Admin | Đặt `ADMIN_PASSCODE` riêng trong biến môi trường backend trước khi khởi động. Khi chưa có Admin, vào `/dang-nhap`, chọn thiết lập quản trị viên đầu tiên, tạo tài khoản như `admin@example.test` bằng mã này. Sau đó đăng nhập bằng email và mật khẩu đã chọn. |

Tài khoản do người chạy tạo, không có mật khẩu dùng chung trong repository.
Chạy `npm --prefix server start` và `npm --prefix client run dev` ở hai terminal.
Mặc định Vite dùng proxy `/api` tới cổng 5000. Nếu cổng đã bận, dùng một cổng
khác cho `PORT` của API, đặt `CLIENT_URL` đúng origin của frontend và đặt
`VITE_API_URL` ở frontend bằng URL của API cục bộ kèm `/api`.
Có thể dùng `npm --prefix client run dev -- --host 127.0.0.1 --port 5174 --strictPort`
để cố định cổng frontend. Kiểm tra `/api/health` và truy cập `/phim`.
Các suất mẫu bắt đầu từ ngày mai nên có thể nằm trong nhóm **Sắp chiếu**.

### Kiểm tra nhanh

Chọn suất, đăng nhập, chọn ghế thường và VIP rồi xác nhận. Kiểm tra lịch sử vé và
thử hủy trước giờ chiếu ít nhất 2 tiếng. Admin xem thống kê tại `/admin`.
`GET /api/bookings?page=1&limit=12` trả danh sách đơn phân trang cho Admin,
với giới hạn 50 đơn mỗi trang. Gọi không có tham số vẫn trả mảng như trước.

MongoDB cục bộ ở chế độ phát triển dùng xác nhận ghi nhật ký để giảm nguy cơ mất
thay đổi mới nhất khi tắt tiến trình đột ngột. Cấu hình này không áp dụng cho Vercel
hoặc Production. Các kiểm thử dừng mongod chỉ sử dụng tiến trình riêng do test tạo.

## Deploy full-stack lên Vercel

Frontend và API được deploy thành **hai Vercel project** trong cùng repository:

1. Import repository trên Vercel lần đầu và đặt **Root Directory** là `server`.
   Vercel dùng `server/vercel.json` để chạy Express dưới dạng serverless function.
2. Thêm biến môi trường cho backend:
   - `MONGO_URI`: connection string của MongoDB Atlas.
   - `JWT_SECRET`: secret dài, ngẫu nhiên; không commit giá trị này vào repository.
   - `NODE_ENV`: `production`.
   - `CLIENT_URL` là origin frontend được phép truy cập API.
   Deploy backend, rồi lấy URL của project (ví dụ `https://cinema-api.vercel.app`).
3. Import cùng repository thành Vercel project thứ hai, đặt **Root Directory** là
   `client`. Đặt **Build Command** là `npm run build`, **Output Directory** là
   `dist`, và thêm biến môi trường `VITE_API_URL` bằng URL backend cộng `/api`
   (ví dụ `https://cinema-api.vercel.app/api`).
4. Deploy frontend. Nếu đổi `VITE_API_URL`, cần redeploy frontend vì biến này
   được nhúng vào lúc build.

Để chạy local, backend vẫn dùng `npm start`/`npm run dev` trong thư mục `server`;
frontend dùng `npm run dev` trong `client`. Tạo file `server/.env` local với
`MONGO_URI` và `JWT_SECRET` trước khi gọi API. Không dùng secret production ở
local hoặc commit file `.env`.

## Khởi tạo lịch chiếu thử nghiệm

Tại thư mục gốc, chạy `npm ci --prefix server` và `npm ci --prefix client`.
Dùng một MongoDB riêng cho thử nghiệm. Máy chủ lấy 25 phim gốc cùng Avengers: Doomsday và Dune 3 từ
`server/data/movies.json` và đọc các thay đổi của Admin từ MongoDB.
Sau khi sửa danh mục gốc trong `client/public/data`, chạy
`npm --prefix server run sync:catalog` rồi kiểm tra diff của hai file JSON.

1. Tạo database cục bộ `cgv_demo` trên localhost hoặc 127.0.0.1. Cấu hình
   `MONGO_URI` trong `server/.env` và đặt biến môi trường `CGV_DEMO_URI`
   của terminal cùng trỏ tới database này. Script chỉ đọc URI từ terminal.
2. Khi API đã dừng, chạy `npm --prefix server run seed:demo`. Trên database
   trống sẽ có 3 rạp, mỗi rạp 3 phòng (60, 70, 80 ghế) và 81 suất thường.
   Mỗi rạp có thêm hai suất chiếu sớm mô phỏng vào sáng ngày đầu cho hai phim mới.
   Tổng cộng có 243 suất gốc và 6 suất mới. Chạy lại trên tuần đã tạo giữ nguyên ID và phim của các suất cũ.
   Lịch 7 ngày bắt đầu từ ngày mai theo giờ Việt Nam. Ngày đầu được lưu
   tại `demoSeeds` với ID `week-v1`. Chạy lại sẽ giữ nguyên tuần đó và
   chỉ bổ sung bản ghi còn thiếu. Phòng khác sơ đồ, phim bị ẩn và khung
   giờ đã có lịch sẽ được bỏ qua. Khi lịch hết hạn, dùng Admin để tạo
   suất mới hoặc dùng một database thử nghiệm trống khác.
3. Nếu ID rạp xung đột hoặc có chỉ mục duy nhất cũ trên tên phòng,
   hãy kiểm tra dữ liệu trước khi tiếp tục. Script không xóa chỉ mục.
4. Khởi động API và frontend trong hai terminal riêng. Để trống
   `VITE_API_URL` khi dùng proxy Vite tới cổng 5000. Đặt `ADMIN_PASSCODE`
   riêng ở backend nếu cần khởi tạo Admin đầu tiên.

### Kiểm thử và Preview

Chạy `npm --prefix client run check`, `npm --prefix client run build`, `npm --prefix client test`,
`npm --prefix server test` và `npm --prefix client run test:e2e`.
Kiểm thử dùng mongod riêng qua mongodb-memory-server-core và Microsoft Edge.
Có thể đặt `MONGOMS_SYSTEM_BINARY` tới mongod có sẵn trên máy.

Trên Vercel, giữ hai project như trên. Trong phạm vi **Preview**, cấu hình
`CLIENT_URL` ở backend bằng origin frontend được phép, `VITE_API_URL` ở frontend
bằng URL API Preview kết thúc bằng `/api`. Dùng secret riêng và tài khoản Atlas
chỉ có quyền trên `cgv_preview_test` thuộc cụm thử nghiệm tách biệt.
Xác minh đích của `MONGO_URI` và `CGV_DEMO_URI` trước khi chạy thủ công
`npm --prefix server run seed:demo -- --preview` từ máy phát triển.
Không đưa `CGV_DEMO_URI` lên Vercel. Function không tự tạo dữ liệu mẫu.
Kiểm tra `/api/health`, số lượng rạp và suất chiếu, F5 trên trang đặt vé,
hai phiên đặt cùng ghế, hủy vé và đối chiếu doanh thu trên Preview.

