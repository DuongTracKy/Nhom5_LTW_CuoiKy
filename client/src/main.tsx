import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { Provider } from 'react-redux';
import { store } from './store/seats';
import { AppProvider } from './context/AppContext';
import { CatalogProvider } from './context/CatalogContext';
import './styles.css';

// TypeScript kiểm tra trường hợp không tìm thấy phần tử #root.
const root = document.getElementById('root');
if (!root) throw new Error('Không tìm thấy thẻ div có id="root" trong index.html');

ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <BrowserRouter>
      <Provider store={store}>
        <AppProvider><CatalogProvider><App /></CatalogProvider></AppProvider>
      </Provider>
    </BrowserRouter>
  </React.StrictMode>
);
