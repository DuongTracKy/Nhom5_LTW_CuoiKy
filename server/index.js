require('dotenv').config();
const app = require('./server');
const { connectDB } = require('./config/db');

const port = process.env.PORT || 5000;
connectDB().then(() => {
  app.listen(port, () => console.log('CGV API đang chạy tại cổng', port));
}).catch(() => {
  console.error('Không thể khởi động. Kiểm tra cấu hình MongoDB, chỉ mục và JWT.');
  process.exit(1);
});
