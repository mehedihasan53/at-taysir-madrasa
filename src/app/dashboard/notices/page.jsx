import {requireAdmin} from '@/lib/require-admin';import {adminNotices} from '@/lib/communication-data';import {NoticeEditor} from '@/components/CommunicationUI';import {B} from '@/components/Locale';import '@/styles/finance.css';import '@/styles/communication.css';
export default async function Page(){await requireAdmin();return <div className="finance-module"><header className="dash-heading"><div><h1><B bn="নোটিশ ব্যবস্থাপনা" en="Notice management"/></h1><p><B bn="খসড়া তৈরি, প্রকাশ ও আর্কাইভ করুন।" en="Draft, publish and archive notices."/></p></div></header><NoticeEditor notices={await adminNotices()}/></div>;}

export const metadata={title:'নোটিশ · ড্যাশবোর্ড | Notices · Dashboard | At-Taysir'};
