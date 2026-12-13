import {L} from '@/components/Locale';
export default function Loading(){return <div role="status" aria-live="polite"><h2><L text={"তথ্য লোড হচ্ছে…"}/></h2><div className="dash-stats">{[1,2,3,4].map(i=><div className="dash-skeleton" key={i}/>)}</div><div className="dash-skeleton tall"/></div>}
