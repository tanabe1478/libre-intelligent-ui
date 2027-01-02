export const examples = {
  'Trip budget': `function App() {
  const [n, set] = useState(3);
  const [train, choose] = useState(true);
  const travel = train ? 48 * n : 115;
  const stay = 180;
  return <box>
    <title>A weekend away</title>
    <slider min={1} max={8} value={n} onChange={set}>Travelers</slider>
    <checkbox checked={train} onChange={choose}>Take the train</checkbox>
    <grid>
      <card><caption>Group total</caption><metric>$ {stay+travel}</metric></card>
      <card><caption>Each pays</caption><metric>$ {((stay+travel)/n).toFixed(2)}</metric></card>
    </grid>
    <bars labels={['Lodging','Transport']} values={[stay,travel]}>Cost breakdown · USD</bars>
    <caption>Train tickets cost $48 each. A rental car costs $115 for the group.</caption>
  </box>;
}`,
  'Launch checklist': `function App() {
  const tasks = ['Review copy', 'Test on mobile', 'Publish release'];
  const [done, set] = useState([]);
  return <box>
    <title>Launch day</title>
    <progress value={done.length} max={tasks.length}>{done.length} of 3 ready</progress>
    {tasks.map(t => <checkbox checked={done.includes(t)} onChange={yes => set(yes ? [...done,t] : done.filter(x => x !== t))}>{t}</checkbox>)}
    <row><button onClick={()=>set([])}>Clear all</button><badge>{done.length === 3 ? 'Ready' : 'In progress'}</badge></row>
  </box>;
}`,
  'Compare plans': `function App() {
  const [term, set] = useState('Monthly');
  const k = term === 'Annual' ? 10 : 1;
  return <card>
    <select options={['Monthly','Annual']} value={term} onChange={set}>Billing</select>
    <table columns={['Plan','Storage','USD']} rows={[['Basic','10 GB',5*k],['Plus','40 GB',12*k],['Team','100 GB',20*k]]}>Plan comparison</table>
    <caption>Annual billing includes two months free. Sample prices.</caption>
  </card>;
}`,
  'Budget flow': `function App() {
  const [save,set] = useState(20);
  return <box>
    <slider min={0} max={40} step={1} value={save} onChange={set}>Save (%)</slider>
    <sankey rows={[["Income","Needs","Rent",40],["Income","Needs","Food",20],
      ["Income","Flexible","Leisure",40-save],["Income","Future","Savings",save]]}>Monthly allocation</sankey>
    <caption>Select a band or label to inspect its share of total income.</caption>
  </box>;
}`,
};
