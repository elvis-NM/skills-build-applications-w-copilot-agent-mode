import { useEffect, useState } from 'react';
import { getJson } from '../api/client.js';
import { CapabilityCard } from './CapabilityCard.js';

type Suggestion = { title: string; focus: string; reason: string };

export default function Workouts() {
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    getJson<{ suggestions: Suggestion[] }>('/api/workouts/suggestions/mona%40example.com')
      .then((data) => { if (active) setSuggestions(data.suggestions); })
      .catch(() => { if (active) setError('Unable to load workout suggestions'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  return (
    <CapabilityCard title="Workout suggestions" description="Recommend workouts from activity patterns." loading={loading} error={error} empty={suggestions.length === 0} emptyText="No workout suggestions yet.">
      <ul>{suggestions.map((suggestion, index) => <li key={`${suggestion.title}-${index}`}><strong>{suggestion.title}</strong> — {suggestion.focus} — {suggestion.reason}</li>)}</ul>
    </CapabilityCard>
  );
}
