import React from 'react';
import { Composition } from 'remotion';
import { Demo } from './demo';
export const Root = () => <Composition id="WardrobeDemo" component={Demo} durationInFrames={360} fps={30} width={1080} height={1920} />;
