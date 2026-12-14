import NextLink from 'next/link';
import {B as Copy} from '@/components/Locale';
import {L} from '@/components/Locale';
import { NoticeGrid as Content } from "../components/Sections";
export default function Notices(){return <section className="sec pg"><div className="w"><h1><L text={"নোটিশ বোর্ড"}/></h1><Content/></div><div className="w public-next"><NextLink href="/contact"><Copy bn="যোগাযোগ করুন" en="Contact us"/> →</NextLink></div></section>}
