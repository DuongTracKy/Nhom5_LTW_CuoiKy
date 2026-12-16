# Nhom5_LTW_CuoiKy

1 Project giả lập website đặt vé xem phim!
Sử dụng ThemovieDB API và Rest API.
Phim rất hoài niệm từ xưa tới nay

## Deploy full-stack lên Vercel

Frontend và API được deploy thành **hai Vercel project** trong cùng repository:

1. Import repository trên Vercel lần đầu và đặt **Root Directory** là `server`.
   Vercel dùng `server/vercel.json` để chạy Express dưới dạng serverless function.
2. Thêm biến môi trường cho backend:
   - `MONGO_URI`: connection string của MongoDB Atlas.
   - `JWT_SECRET`: secret dài, ngẫu nhiên; không commit giá trị này vào repository.
   - `NODE_ENV`: `production`.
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

