// Type surface of the inherited campus module (plain JS, see campus.jsx). Kept deliberately loose.
/* eslint-disable @typescript-eslint/no-explicit-any */
import type { ComponentType, ReactNode } from 'react';
export const CPConsole: ComponentType;
export const CampusRouter: ComponentType;
export const CPNavGate: ComponentType;
export const CPBoundary: ComponentType<{ children?: ReactNode }>;
export const DineHome: ComponentType;
export const LateNight: ComponentType;
export const CPKitchenOrders: ComponentType<{ rid: string }>;
export function CPDish(item: { name: string; category?: string }): string;
export function CPDelCount(s: any, rid: string): number;
export function cpAddExpense(e: { place: string; amount: number; cat: string; note?: string }): void;
export function campusExtendData(): void;
export function cpTab(tab: string, n?: string, p?: any): void;
export function cpSetDemoTime(hhmm: string): void;
