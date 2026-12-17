import { useEffect, useState } from 'react';
import { timeZone } from '../utils/cinemaTime';

const timeFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

const dateFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone,
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

function formatVietnamNow(now: Date) {
  return {
    time: timeFormatter.format(now),
    date: dateFormatter.format(now),
  };
}

export default function VietnamClock() {
  const [clock, setClock] = useState(() => formatVietnamNow(new Date()));

  useEffect(() => {
    setClock(formatVietnamNow(new Date()));
    const intervalId = window.setInterval(() => {
      setClock(formatVietnamNow(new Date()));
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  return (
    <div
      className="vn-clock"
      aria-label={`Giờ Việt Nam hiện tại: ${clock.time}, ${clock.date}`}
      title="Giờ Việt Nam (Asia/Ho_Chi_Minh)"
    >
      <time className="vn-clock-time">{clock.time}</time>
      <span className="vn-clock-date">{clock.date}</span>
    </div>
  );
}
