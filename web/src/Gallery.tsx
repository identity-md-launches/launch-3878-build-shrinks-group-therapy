import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { MAX_SUPPLY } from './config';
import { Dialog } from './ui';

interface Sample {
  id: number; name: string; local: string;
  attributes: { trait_type: string; value: string; rarity: number }[];
}
interface Family { name: string; type: string; count: number }

const load = async <T,>(path: string): Promise<T> => {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path} returned ${response.status}`);
  return response.json() as Promise<T>;
};
const trait = (sample: Sample, name: string) => sample.attributes.find((a) => a.trait_type === name)?.value ?? '';

export function Gallery() {
  const [family, setFamily] = useState('');
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<Sample | null>(null);
  const { data, isError, refetch } = useQuery({
    queryKey: ['samples'], staleTime: Infinity,
    queryFn: async () => ({
      samples: await load<Sample[]>('./samples/index.json'),
      families: await load<Family[]>('./samples/families.json'),
    }),
  });
  const samples = data?.samples ?? [];
  // Without a filter, start with one portrait per family.
  const shown = samples.filter((sample) => family ? trait(sample, 'Archetype') === family
    : all || samples.find((other) => trait(other, 'Archetype') === trait(sample, 'Archetype')) === sample);

  return (
    <section id="gallery" className="band gallery" aria-labelledby="gallery-title">
      <div className="wrap">
        <div className="section-head">
          <h2 id="gallery-title">Meet the group</h2>
          <p>Twelve families make up the 1,000. These {data?.samples.length ?? 36} are real pieces from the edition. Pick one to see its traits and how rare each is.</p>
        </div>
        {isError && (
          <div className="empty">
            <p>Unable to load the sample portraits. Check your connection and try again.</p>
            <button className="button" onClick={() => refetch()}>Load portraits</button>
          </div>
        )}
        {data && (
          <div className="gallery-body">
            <label className="field family-select">
              <span>Family</span>
              <select value={family} onChange={(event) => setFamily(event.target.value)}>
                <option value="">All families</option>
                {data.families.map(({ name }) => <option key={name}>{name}</option>)}
              </select>
            </label>
            <ul className="roster" aria-label="Families">
              <li><button aria-pressed={family === ''} onClick={() => setFamily('')}><strong>All families</strong><span className="number">1,000</span></button></li>
              {data.families.map(({ name, type, count }) => (
                <li key={name}>
                  <button aria-pressed={family === name} onClick={() => setFamily(name)}>
                    <strong>{name}</strong><span className="number">{count}</span><span className="role">{type}</span>
                  </button>
                </li>
              ))}
            </ul>
            <div>
              <p className="visually-hidden" role="status">{shown.length} portraits shown</p>
              <ul className={`panels ${family ? 'panels-few' : ''}`}>
                {shown.map((sample) => (
                  <li key={sample.id}>
                    <button onClick={() => setOpen(sample)}>
                      <img src={`./${sample.local}`} width={512} height={512} loading="lazy" alt="" />
                      <span className="caption"><strong>{trait(sample, 'Archetype')}</strong><span>#{sample.id}</span></span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="gallery-link">
                {!family && !all && <button className="button button-quiet" onClick={() => setAll(true)}>Show all {samples.length} samples</button>}
                <a href="./rarity.json" download="shrinks-rarity.json">Download the full rarity report</a>
              </p>
            </div>
          </div>
        )}
      </div>
      <Dialog open={open !== null} onClose={() => setOpen(null)} title={open ? `${trait(open, 'Archetype')} #${open.id}` : ''} className="detail">
        {open && (
          <div className="detail-body">
            <img src={`./${open.local}`} width={512} height={512} alt={`${trait(open, 'Archetype')}, ${trait(open, 'Character').toLowerCase()}, wearing ${trait(open, 'Clothing').toLowerCase()} on the purple couch`} />
            <table>
              <thead><tr><th scope="col">Trait</th><th scope="col">Value</th><th scope="col">Of {MAX_SUPPLY.toLocaleString('en')}</th></tr></thead>
              <tbody>
                {open.attributes.map(({ trait_type, value, rarity }) => (
                  <tr key={trait_type}><th scope="row">{trait_type}</th><td>{value}</td><td className="number">{Math.round(rarity * 10)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Dialog>
    </section>
  );
}
