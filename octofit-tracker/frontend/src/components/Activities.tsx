import { useEffect, useState } from 'react';
import { getJson } from '../api/client.js';
import { CapabilityCard } from './CapabilityCard.js';

type Activity = { user: string; team: string; type: string; minutes: number; points: number; occurredAt: string };

export default function Activities() {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    getJson<{ activities: Activity[] }>('/api/activities')
      .then((data) => { if (active) setActivities(data.activities); })
      .catch(() => { if (active) setError('Unable to load activities'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  return (
    <CapabilityCard title="Activities" description="Track student activity minutes and points." loading={loading} error={error} empty={activities.length === 0} emptyText="No activities yet.">
      <ul>{activities.map((activity, index) => <li key={`${activity.type}-${index}`}>{activity.user} — {activity.team} — {activity.type} — {activity.minutes} minutes ({activity.points} points) — {activity.occurredAt}</li>)}</ul>
    </CapabilityCard>
  );
}
