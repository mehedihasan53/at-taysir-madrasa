import {requireAdmin} from '@/lib/require-admin';import {getOptions} from '@/lib/student-data';import {Heading} from '@/components/StudentUI';import StudentForm from '@/components/StudentForm';
export default async function NewStudent(){await requireAdmin();const o=await getOptions();return <><Heading title="নতুন শিক্ষার্থী ভর্তি" subtitle="শিক্ষার্থীর ব্যক্তিগত তথ্য ও শিক্ষাবর্ষের ক্লাস/রোল সংরক্ষণ করুন।"/><section className="dash-panel"><StudentForm mode="create" {...o}/></section></>}

export const metadata={title:'নতুন · শিক্ষার্থী | New · Students · Dashboard | At-Taysir'};
