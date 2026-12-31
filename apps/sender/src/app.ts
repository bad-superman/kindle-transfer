import { PropsWithChildren, useEffect } from "react";
import { transfer } from "./boot";
import "./styles/app.css";

function App({ children }: PropsWithChildren) {
  useEffect(() => {
    void transfer.start();
  }, []);
  return children;
}

export default App;
