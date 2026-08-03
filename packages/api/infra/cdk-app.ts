#!/usr/bin/env node
import { App } from 'aws-cdk-lib';
import { RulesStack } from './rules-stack';

const app = new App();
new RulesStack(app, 'ChokkoDmnRulesStack');
