import { useState } from "react";

function App() {
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function connectBackend() {
    setLoading(true);

    try {
      const response = await fetch("/api/");

      if (!response.ok) {
        throw new Error("Request failed");
      }

      const data = await response.json();
      setMessage(data.message);
    } catch {
      setMessage("Cannot connect to the backend.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h1>Document Q&A Assistant</h1>

      <button onClick={connectBackend} disabled={loading}>
        {loading ? "Connecting..." : "Connect backend"}
      </button>

      <p>{message}</p>
    </div>
  );
}

export default App;
