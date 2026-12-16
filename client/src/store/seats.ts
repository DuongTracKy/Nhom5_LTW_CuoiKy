import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit';

export const seatLimit = 8;
const seats = createSlice({
  name: 'seats',
  initialState: [] as string[],
  reducers: {
    toggle(state, { payload }: PayloadAction<string>) {
      if (state.includes(payload)) return state.filter(seat => seat !== payload);
      return state.length < seatLimit ? [...state, payload].sort() : state;
    },
    clear() { return []; },
    excludeSold(state, { payload }: PayloadAction<string[]>) {
      return state.some(seat => payload.includes(seat))
        ? state.filter(seat => !payload.includes(seat)) : state;
    },
  },
});

export const { toggle, clear, excludeSold } = seats.actions;
export const store = configureStore({ reducer: { seats: seats.reducer } });
export type RootState = ReturnType<typeof store.getState>;
