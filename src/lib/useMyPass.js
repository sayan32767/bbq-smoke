import { useNavigate } from 'react-router-dom';

const PASS_KEY = 'bbq_pass_code';

function readSavedCode() {
  try {
    return window.localStorage.getItem(PASS_KEY) || '';
  } catch {
    return '';
  }
}

// Shared "My pass" behavior for the header, sidebar and footer.
// A saved pass code opens its pass page. Without one, it opens the pass entry page.
export default function useMyPass() {
  const navigate = useNavigate();

  function handleMyPass(e) {
    if (e) e.preventDefault();
    const saved = readSavedCode();
    if (saved) navigate(`/pass/${encodeURIComponent(saved)}`);
    else navigate('/pass');
  }

  return { handleMyPass };
}
