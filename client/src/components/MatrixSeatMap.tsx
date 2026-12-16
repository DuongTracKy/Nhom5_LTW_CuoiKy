interface SeatMapProps {
  capacity?: number;
  rows: number;
  cols: number;
  vipRows: number[];
  selectedSeats: string[];
  occupiedSeats: string[];
  onToggle: (seat: string) => void;
  disabled?: boolean;
}

const ROWS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export default function MatrixSeatMap({
  capacity,
  rows,
  cols,
  vipRows,
  selectedSeats,
  occupiedSeats,
  onToggle,
  disabled = false,
}: SeatMapProps) {
  const safeRows = Math.min(26, Math.max(1, rows));
  const safeCols = Math.min(30, Math.max(1, cols));

  return (
    <>
      <div className="screen">MÀN HÌNH CHIẾU</div>
      <div className="seat-chart" aria-label="Sơ đồ chọn ghế">
        {ROWS.slice(0, safeRows).map((row, rowIndex) => {
          const isVip = vipRows.includes(rowIndex);
          return (
            <div className="seat-row" key={row}>
              <span className="row-label">{row}</span>
              {Array.from({ length: Math.min(safeCols, (capacity ?? safeRows * safeCols) - rowIndex * safeCols) }, (_, index) => {
                const seat = `${row}${index + 1}`;
                const occupied = occupiedSeats.includes(seat);
                const selected = selectedSeats.includes(seat);
                return (
                  <button
                    key={seat}
                    type="button"
                    disabled={occupied || disabled}
                    aria-pressed={selected}
                    title={
                      occupied
                        ? `Ghế ${seat} đã đặt`
                        : isVip
                          ? `Ghế VIP ${seat}`
                          : `Ghế thường ${seat}`
                    }
                    className={`seat ${isVip ? 'seat-vip' : ''} ${occupied ? 'occupied' : ''} ${selected ? 'selected' : ''}`}
                    onClick={() => onToggle(seat)}
                  >
                    {index + 1}
                  </button>
                );
              })}
              <span className="row-label">{row}</span>
            </div>
          );
        })}
      </div>
      <div className="seat-legend">
        <span><i className="seat-available" />Ghế thường</span>
        <span><i className="seat-vip-sample" />Ghế VIP</span>
        <span><i className="seat-selected" />Đang chọn</span>
        <span><i className="seat-occupied" />Đã đặt</span>
      </div>
    </>
  );
}
