export interface DmnInputData {
  id: string;
  name: string;
  typeRef: string;
}

export interface DmnDecisionTableInput {
  id: string;
  label?: string;
  expressionText: string;
  typeRef?: string;
}

export interface DmnDecisionTableOutput {
  id: string;
  name: string;
  label?: string;
  typeRef?: string;
}

export interface DmnDecisionTableRule {
  id: string;
  inputEntries: string[];
  outputEntries: string[];
}

export interface DmnDecisionTable {
  hitPolicy: string;
  inputs: DmnDecisionTableInput[];
  outputs: DmnDecisionTableOutput[];
  rules: DmnDecisionTableRule[];
}

export interface DmnLiteralExpression {
  text: string;
}

export interface DmnBKMParameter {
  id: string;
  name: string;
  typeRef: string;
}

export interface DmnBKM {
  id: string;
  name: string;
  parameters: DmnBKMParameter[];
  decisionTable?: DmnDecisionTable;
  literalExpression?: DmnLiteralExpression;
}

export interface DmnInvocationBinding {
  paramName: string;
  expressionText: string;
}

export interface DmnInvocation {
  bkmName: string;
  bindings: DmnInvocationBinding[];
}

export interface DmnDecision {
  id: string;
  name: string;
  typeRef?: string;
  requiredInputs: string[];
  requiredDecisions: string[];
  requiredBKMs: string[];
  decisionTable?: DmnDecisionTable;
  literalExpression?: DmnLiteralExpression;
  invocation?: DmnInvocation;
}

export interface DmnModel {
  id: string;
  name: string;
  namespace: string;
  inputData: DmnInputData[];
  bkms: DmnBKM[];
  decisions: DmnDecision[];
}
