import { CatalogueLoadingState } from "../../../../components/catalogue/catalogue-states";
import { Container } from "../../../../components/ui/primitives";

export default function ProductLoading() {
  return (
    <Container>
      <CatalogueLoadingState />
    </Container>
  );
}
