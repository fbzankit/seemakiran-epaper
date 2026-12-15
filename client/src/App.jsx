import { lazy, Suspense } from 'react';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { SiteProvider } from './SiteContext.jsx';
import Layout from './components/Layout.jsx';
import Home from './pages/Home.jsx';
import Reader, { LatestRedirect } from './pages/Reader.jsx';
import './styles/site.css';

// The admin panel is a separate chunk so readers never download it.
const AdminApp = lazy(() => import('./admin/AdminApp.jsx'));

function NotFound() {
  return (
    <main className="wrap notfound">
      <h1>पेज नहीं मिला</h1>
      <Link className="btn btn-primary" to="/">होम पर जाएँ</Link>
    </main>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/admin/*" element={<Suspense fallback={null}><AdminApp /></Suspense>} />
        <Route element={<SiteProvider><Layout /></SiteProvider>}>
          <Route index element={<Home />} />
          <Route path="epaper" element={<LatestRedirect />} />
          <Route path="epaper/:date" element={<Reader />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
