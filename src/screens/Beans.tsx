import { BeanLibrary } from "../components/BeanLibrary";
import { PlaceHead } from "../components/PlaceHead";

/** The library on its own, for when a form sends you to look something up. */
export function Beans() {
  return (
    <div>
      <PlaceHead title="Beans" sub="Edit a bean here and every roast of it follows." />
      <BeanLibrary />
    </div>
  );
}
