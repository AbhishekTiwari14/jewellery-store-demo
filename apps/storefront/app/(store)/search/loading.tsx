import { CatalogueLoadingState } from "../../../components/catalogue/catalogue-states";
import { Container } from "../../../components/ui/primitives";

export default function SearchLoading() {
  return (
    <Container>
      <CatalogueLoadingState />
    </Container>
  );
}
