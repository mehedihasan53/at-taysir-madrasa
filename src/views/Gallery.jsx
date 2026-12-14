import NextLink from 'next/link';
import {B as Copy} from '@/components/Locale';
import {L} from '@/components/Locale';
import { GalleryGrid as Content } from "../components/Sections";
export default function Gallery(){return <section className="sec pg"><div className="w"><h1><L text={"ফটো গ্যালারি"}/></h1><Content/></div><div className="w public-next"><NextLink href="/about"><Copy bn="মাদ্রাসা সম্পর্কে জানুন" en="About the madrasa"/> →</NextLink></div></section>}
