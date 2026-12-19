import { createRoot } from 'react-dom/client';
import { LibreUI } from 'libre-intelligent-ui/react';
import 'libre-intelligent-ui/style.css';

const source = `function App() {
  const [count, setCount] = useState(1);
  return <box>
    <metric>Count: {count}</metric>
    <button onClick={() => setCount(n => n + 1)}>Add one</button>
  </box>;
}`;

createRoot(document.getElementById('root')!).render(<LibreUI source={source} />);
