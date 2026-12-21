import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import LoginPage from '../pages/LoginPage';
import RegisterPage from '../pages/RegisterPage';
const LibraryApp = lazy(() => import('../LibraryApp'));
import PublicHomePage from '../pages/PublicHomePage';
import { AccountBoundary, AdminGuard } from '../components/AccountBoundary';
import AdminLayout from '../layouts/AdminLayout';
const AdminPage = lazy(() => import('../pages/AdminPage'));
import { memberRoutes, adminRoutes } from './paths';
import PublicCollectionPage from '../pages/PublicCollectionPage';
import PublicBookPage from '../pages/PublicBookPage';
const ContentLandingPage = lazy(() => import('../pages/ContentLandingPage'));
const AdminContentPage = lazy(() => import('../pages/AdminContentPage'));
const ContentDetailPage = lazy(() => import('../pages/ContentDetailPage'));
import { useAuth } from '../features/auth/AuthContext';
function MemberApp() {
 const { user } = useAuth();
 return <LibraryApp key={user?.id} />;
}
export default function AppRouter() {
 return <BrowserRouter><Suspense fallback={<p className="p-6">Memuat halaman...</p>}><Routes>
   <Route path="/" element={<PublicHomePage />} />
   <Route path="/koleksi" element={<PublicCollectionPage />} />
   <Route path="/koleksi/:bookSlug" element={<PublicBookPage />} />
   <Route path="/artikel" element={<ContentLandingPage type="artikel" />} />
   <Route path="/artikel/:contentSlug" element={<ContentDetailPage type="artikel" />} />
   <Route path="/pengumuman" element={<ContentLandingPage type="pengumuman" />} />
   <Route path="/pengumuman/:contentSlug" element={<ContentDetailPage type="pengumuman" />} />
   <Route path="/kreasi" element={<ContentLandingPage type="kreasi" />} />
   <Route path="/kreasi/:contentSlug" element={<ContentDetailPage type="kreasi" />} />
   <Route path="/login" element={<LoginPage />} /><Route path="/register" element={<RegisterPage />} />
   <Route path="/app" element={<AccountBoundary />} />
   <Route path="/app/:username" element={<AccountBoundary />}>
     {memberRoutes.map(path => <Route key={path} path={path} element={<MemberApp />} />)}
     <Route element={<AdminGuard />}><Route element={<AdminLayout />}>
       <Route path="unggah-artikel" element={<AdminContentPage />} />
       {adminRoutes.filter(([path, , superOnly]) => !superOnly && path !== 'unggah-artikel').map(([path]) => <Route key={path} path={path} element={<AdminPage />} />)}
       <Route element={<AdminGuard superOnly />}>{adminRoutes.filter(([, , superOnly]) => superOnly).map(([path]) => <Route key={path} path={path} element={<AdminPage />} />)}</Route>
     </Route></Route>
   </Route>
   <Route path="*" element={<div className="p-8"><h1>Halaman tidak ditemukan</h1><Link to="/app">Kembali ke aplikasi</Link></div>} />
 </Routes></Suspense></BrowserRouter>;
}
