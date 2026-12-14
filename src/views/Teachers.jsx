import NextLink from 'next/link';
import {B as Copy} from '@/components/Locale';
import {B,L} from '@/components/Locale';
import { TeacherGrid as Content } from "../components/Sections";
export default function Teachers(){return <section className="sec pg"><div className="w"><h1><B bn="প্রতিষ্ঠানের নেতৃত্ব" en="Madrasa leadership"/></h1><Content/></div><div className="w public-next"><NextLink href="/contact"><Copy bn="যোগাযোগ" en="Contact us"/> →</NextLink></div></section>}
