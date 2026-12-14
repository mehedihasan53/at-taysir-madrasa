import NextLink from 'next/link';
import {B as Copy} from '@/components/Locale';
import {L} from '@/components/Locale';
import { DepartmentGrid as Content } from "../components/Sections";
export default function Departments(){return <section className="sec pg"><div className="w"><h1><L text={"আমাদের বিভাগসমূহ"}/></h1><Content standalone/></div><div className="w public-next"><NextLink href="/classes"><Copy bn="ক্লাস ও বিষয়" en="Classes and subjects"/> →</NextLink></div></section>}
