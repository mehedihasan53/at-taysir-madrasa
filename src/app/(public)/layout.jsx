import Header from '@/components/Header';import Footer from '@/components/Footer';
export default function Layout({children}){return <><Header/><main id="public-main" tabIndex={-1}>{children}</main><Footer/></>}
