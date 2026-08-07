import { LoadingState } from "../components/system-state";
import { Container } from "../components/ui/primitives";

export default function Loading() {
  return (
    <Container>
      <LoadingState />
    </Container>
  );
}
