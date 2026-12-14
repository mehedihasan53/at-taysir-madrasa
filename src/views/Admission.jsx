import Link from 'next/link';
import {B,L} from '@/components/Locale';
import { Admission as Content } from "../components/Sections";
export default function Admission(){return <section className="sec pg"><div className="w"><h1><L text={"ভর্তি তথ্য"}/></h1><Content/>
<section className="inquiry"><h2><B bn="ফোন করার আগে" en="Before you call"/></h2>
<ul>
<li><B bn="কোন বিভাগ ও শ্রেণিতে ভর্তি হতে চান তা ঠিক করুন।" en="Choose the department and class you are interested in."/></li>
<li><B bn="বয়স, আসন, সময়সূচি ও ফি সম্পর্কে জেনে নিন।" en="Ask about age, available places, schedules and fees."/></li>
<li><B bn="কী কী কাগজ লাগবে এবং কখন আসবেন তা নিশ্চিত করুন।" en="Confirm what to bring and when to visit."/></li>
</ul><div className="acts"><Link href="/classes" className="btn o"><B bn="ক্লাস ও বিষয়" en="Classes and subjects"/></Link>
<Link className="btn o" href="/contact"><B bn="ঠিকানা দেখুন" en="Find us"/></Link></div></section></div></section>}
