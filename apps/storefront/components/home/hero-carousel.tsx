"use client";

import Link from "next/link";
import {
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import type { HomepageHeroSlide } from "../../lib/homepage-hero";
import { ProductImage } from "../catalogue/product-image";
import { ArrowIcon } from "../icons";
import { Badge, Eyebrow, Heading, Text } from "../ui/primitives";

const AUTOPLAY_DELAY_MS = 6_000;
const SWIPE_THRESHOLD_PX = 48;

type HeroCarouselProps = Readonly<{
  autoplay?: boolean;
  demoMode: boolean;
  intervalMs?: number;
  slides: readonly HomepageHeroSlide[];
}>;

function PreviousIcon() {
  return <ArrowIcon className="hero-carousel__previous-icon" />;
}

export function HeroCarousel({
  autoplay = true,
  demoMode,
  intervalMs = AUTOPLAY_DELAY_MS,
  slides,
}: HeroCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const [interactionVersion, setInteractionVersion] = useState(0);
  const [isDocumentVisible, setIsDocumentVisible] = useState(true);
  const [isFocusWithin, setIsFocusWithin] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isPointerInteracting, setIsPointerInteracting] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [failedImages, setFailedImages] = useState<ReadonlySet<string>>(() => new Set());
  const pointerStartX = useRef<number | undefined>(undefined);
  const viewportId = useId();

  const selectSlide = useCallback(
    (requestedIndex: number, announce: boolean) => {
      if (slides.length === 0) return;

      const nextIndex = (requestedIndex + slides.length) % slides.length;
      setActiveIndex(nextIndex);

      if (announce) {
        const nextSlide = slides[nextIndex];
        setInteractionVersion((value) => value + 1);
        setAnnouncement(
          nextSlide === undefined
            ? ""
            : `Slide ${nextIndex + 1} of ${slides.length}: ${nextSlide.title ?? nextSlide.alt}`,
        );
      }
    },
    [slides],
  );

  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsDocumentVisible(document.visibilityState !== "hidden");
    };

    handleVisibilityChange();
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;

    const motionPreference = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );
    const handleMotionPreference = () => {
      setPrefersReducedMotion(motionPreference.matches);
    };

    handleMotionPreference();
    motionPreference.addEventListener("change", handleMotionPreference);
    return () => {
      motionPreference.removeEventListener("change", handleMotionPreference);
    };
  }, []);

  useEffect(() => {
    const isPaused =
      !autoplay ||
      isFocusWithin ||
      isHovered ||
      isPointerInteracting ||
      !isDocumentVisible ||
      prefersReducedMotion;
    if (isPaused || slides.length < 2) return;

    const timeoutId = window.setTimeout(() => {
      selectSlide(activeIndex + 1, false);
    }, intervalMs);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [
    activeIndex,
    autoplay,
    interactionVersion,
    isDocumentVisible,
    isFocusWithin,
    isHovered,
    intervalMs,
    isPointerInteracting,
    prefersReducedMotion,
    selectSlide,
    slides.length,
  ]);

  const handleBlur = (event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setIsFocusWithin(false);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      selectSlide(activeIndex - 1, true);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      selectSlide(activeIndex + 1, true);
    }
  };

  const handlePointerDown = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType === "touch" || event.pointerType === "pen") {
      pointerStartX.current = event.clientX;
      setIsPointerInteracting(true);
    }
  };

  const handlePointerEnd = (event: PointerEvent<HTMLElement>) => {
    const startX = pointerStartX.current;
    pointerStartX.current = undefined;
    setIsPointerInteracting(false);

    if (startX === undefined) return;

    const distance = event.clientX - startX;
    if (Math.abs(distance) < SWIPE_THRESHOLD_PX) return;

    event.preventDefault();
    selectSlide(activeIndex + (distance < 0 ? 1 : -1), true);
  };

  if (slides.length === 0) return null;

  return (
    <section
      aria-label="Featured jewellery"
      aria-roledescription="carousel"
      className="section catalogue-hero"
      id="atelier"
      onBlurCapture={handleBlur}
      onFocusCapture={() => setIsFocusWithin(true)}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onPointerCancel={handlePointerEnd}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerEnd}
    >
      <div className="container">
        <div className="hero-carousel">
          <div className="hero-carousel__viewport" id={viewportId}>
            <div
              className="hero-carousel__track"
              style={{ transform: `translate3d(-${activeIndex * 100}%, 0, 0)` }}
            >
              {slides.map((slide, index) => {
                const isActive = index === activeIndex;
                const imageKey = `${slide.id}:${slide.image ?? ""}:${slide.mobileImage ?? ""}`;

                return (
                  <article
                    aria-hidden={!isActive}
                    aria-label={`${index + 1} of ${slides.length}`}
                    aria-roledescription="slide"
                    className="hero-carousel__slide"
                    key={slide.id}
                    role="group"
                  >
                    <div className="hero-carousel__copy">
                      {demoMode && index === 0 ? (
                        <Badge tone="accent">Store preview</Badge>
                      ) : null}
                      {slide.eyebrow === undefined ? null : (
                        <Eyebrow>{slide.eyebrow}</Eyebrow>
                      )}
                      {slide.title === undefined ? null : (
                        <Heading as={index === 0 ? "h1" : "h2"}>
                          {slide.title}
                        </Heading>
                      )}
                      {slide.description === undefined ? null : (
                        <Text>{slide.description}</Text>
                      )}
                      {slide.ctaLabel === undefined ||
                      slide.href === undefined ? null : (
                        <div className="hero__actions">
                          <Link
                            className="button button--primary"
                            href={slide.href}
                            tabIndex={isActive ? 0 : -1}
                          >
                            {slide.ctaLabel}
                            <ArrowIcon className="button__icon" />
                          </Link>
                          {slide.secondaryCtaLabel === undefined ||
                          slide.secondaryHref === undefined ? null : (
                            <Link
                              className="button button--text"
                              href={slide.secondaryHref}
                              tabIndex={isActive ? 0 : -1}
                            >
                              {slide.secondaryCtaLabel}
                            </Link>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="hero-carousel__visual">
                      {slide.image === undefined || failedImages.has(imageKey) ? (
                        <div
                          aria-hidden="true"
                          className="hero-carousel__placeholder"
                        />
                      ) : (
                        <picture className="hero-carousel__picture">
                          {slide.mobileImage === undefined ? null : (
                            <source
                              media="(max-width: 41.999rem)"
                              srcSet={slide.mobileImage}
                            />
                          )}
                          <ProductImage
                            alt={slide.alt}
                            className="hero-carousel__image"
                            eager={index === 0}
                            onError={() => setFailedImages((current) => new Set(current).add(imageKey))}
                            url={slide.image}
                          />
                        </picture>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>

          {slides.length < 2 ? null : (
            <div className="hero-carousel__controls">
              <button
                aria-controls={viewportId}
                aria-label="Show previous hero slide"
                className="hero-carousel__arrow"
                onClick={() => selectSlide(activeIndex - 1, true)}
                type="button"
              >
                <PreviousIcon />
              </button>
              <div aria-label="Choose a hero slide" className="hero-carousel__dots">
                {slides.map((slide, index) => (
                  <button
                    aria-controls={viewportId}
                    aria-current={index === activeIndex ? "true" : undefined}
                    aria-label={`Show slide ${index + 1}: ${slide.title ?? slide.alt}`}
                    className="hero-carousel__dot"
                    key={slide.id}
                    onClick={() => selectSlide(index, true)}
                    type="button"
                  />
                ))}
              </div>
              <button
                aria-controls={viewportId}
                aria-label="Show next hero slide"
                className="hero-carousel__arrow"
                onClick={() => selectSlide(activeIndex + 1, true)}
                type="button"
              >
                <ArrowIcon />
              </button>
            </div>
          )}
          <p aria-live="polite" aria-atomic="true" className="sr-only">
            {announcement}
          </p>
        </div>
      </div>
    </section>
  );
}
