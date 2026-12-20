'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { LandingPage, type LandingCard } from '@/components/blocks/LandingPage';
import { ROUTES } from '@/lib/navigation/routes';
import { WORKS_CATEGORIES } from '@/lib/dummy-data/works/works';

export function WorksClient() {
  const router = useRouter();
  const cards: LandingCard[] = WORKS_CATEGORIES.map((category, index) => ({
    id: category.id,
    title: category.title,
    tagline: category.tagline,
    image: category.image,
    priority: index < 3,
    onSelect: () => router.push(`${ROUTES.works}/${category.id}`),
  }));
  return <LandingPage cards={cards} />;
}
