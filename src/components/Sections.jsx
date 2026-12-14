import {publicNotices} from '@/lib/communication-data';
import {PublicNoticeCards} from './CommunicationUI';
import {B,L} from '@/components/Locale';
import Link from 'next/link';
import {departments,photos,address} from '../data/content';
import DirectorCard from './DirectorCard';
export function Admission(){return <div className="admission-panel"><div><h2><L text={"ভর্তি সংক্রান্ত তথ্য"}/></h2><p><L text={"আবাসিক, অনাবাসিক ও ডে-কেয়ার। বালক ও বালিকা শাখা। ভর্তি প্রক্রিয়া, ফি ও প্রয়োজনীয় কাগজপত্র জানতে সরাসরি যোগাযোগ করুন।"}/></p></div><a className="btn p" href="tel:01766522844"><L text={"ভর্তির জন্য ফোন করুন"}/></a></div>}
export function DepartmentGrid({standalone=false}){const Title=standalone?"h2":"h3";return <div className="grid g3">{departments.map((name,i)=><article className="card department" key={name}><span className="number"><B bn={(i+1).toLocaleString('bn-BD')} en={String(i+1)}/></span><Title><L text={name}/></Title>{i===4&&<p><L text={"শিশু শ্রেণী থেকে ৫ম শ্রেণী পর্যন্ত"}/></p>}</article>)}</div>}
export function TeacherGrid(){return <DirectorCard standalone/>}
export async function NoticeGrid({limit=50}){return <PublicNoticeCards data={await publicNotices(limit)}/>;}
export async function HomeNoticeSection(){const data=await publicNotices(3);if(!data.unavailable&&!data.rows.length)return null;return <HomeSection title="সর্বশেষ নোটিশ" to="/notices" alt><PublicNoticeCards data={data}/></HomeSection>}
export function HomeGallerySection(){return photos.length?<HomeSection title="ফটো গ্যালারি" to="/gallery"><GalleryGrid/></HomeSection>:null}
export function GalleryGrid(){return photos.length?<div className="grid g3">{photos.map(photo=><figure className="card" key={photo.id}><img className="gallery-img" src={photo.src} alt={photo.alt} loading="lazy"/><figcaption>{photo.alt}</figcaption></figure>)}</div>:<div className="card empty gallery-empty" role="status"><B bn="এখনো কোনো ছবি প্রকাশ করা হয়নি।" en="No photos have been published yet."/></div>}
export function ContactInfo({standalone=false}){const Title=standalone?"h2":"h3";return <div className="two"><div className="card"><Title><L text={"সরাসরি যোগাযোগ"}/></Title><p><L text={"পরিচালক: হাফেজ মোঃ আব্বাস দেওয়ান"}/></p><p><a href="tel:01766522844"><L text={"০১৭৬৬৫২২৮৪৪"}/></a></p></div><div className="card location-card"><Title><L text={"আমাদের ঠিকানা"}/></Title><p><L text={address}/></p><a className="btn o" target="_blank" rel="noopener noreferrer" href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(address)}><L text={"ম্যাপে ঠিকানা খুঁজুন ↗"}/></a></div></div>}
export function HomeSection({title,to,children,alt=false}){return <section className={'sec '+(alt?'alt':'')}><div className="w"><div className="section-heading"><h2><L text={title}/></h2>{to&&<Link href={to}><L text={"বিস্তারিত দেখুন →"}/></Link>}</div>{children}</div></section>}
