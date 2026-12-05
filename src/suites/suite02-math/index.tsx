import React from 'react';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {
  AverageCalc,
  BaseConverterCalc,
  CombinatoricsCalc,
  FractionCalc,
  GcdLcmCalc,
  PercentageCalc,
  PrimeFactorCalc,
  RatioCalc,
  RemainderCalc,
  RoundingSigFigsCalc,
  SciNotationCalc,
  ScientificCalc,
  StandardCalc,
} from './partA';
import {
  CalculusCalc,
  ComplexCalc,
  CoordGeomCalc,
  EquationGrapher,
  ExpLogCalc,
  Geometry2DCalc,
  LinearSolver,
  MatrixCalc,
  ProbabilityCalc,
  QuadraticSolver,
  RegressionCalc,
  SequenceCalc,
  StatisticsCalc,
  TrigUnitCircle,
} from './partB';
import {
  AlgebraSolver,
  CircleCalc,
  DistanceCalc,
  FactorCalc,
  FactorialCalc,
  Geometry3DCalc,
  LogarithmCalc,
  MidpointCalc,
  PolynomialCalc,
  PowerRootCalc,
  PrimeGeneratorCalc,
  ProportionCalc,
  PythagoreanCalc,
  RandomNumberGen,
  RomanNumeralCalc,
  SimultaneousSolver,
  SlopeCalc,
  StdDevCalc,
  TriangleSolverCalc,
  WeightedAverageCalc,
} from './partC';

const Suite02View: React.FC<ToolComponentProps> = (props) => {
  switch (props.tool.componentKey) {
    case 's02-standard': return <StandardCalc {...props} />;
    case 's02-scientific': return <ScientificCalc {...props} />;
    case 's02-percentage': return <PercentageCalc {...props} />;
    case 's02-fraction': return <FractionCalc {...props} />;
    case 's02-ratio': return <RatioCalc {...props} />;
    case 's02-proportion': return <ProportionCalc {...props} />;
    case 's02-average': return <AverageCalc {...props} />;
    case 's02-weighted-avg': return <WeightedAverageCalc {...props} />;
    case 's02-stddev': return <StdDevCalc {...props} />;
    case 's02-random': return <RandomNumberGen {...props} />;
    case 's02-rounding': return <RoundingSigFigsCalc {...props} />;
    case 's02-scinotation': return <SciNotationCalc {...props} />;
    case 's02-prime': return <PrimeFactorCalc {...props} />;
    case 's02-prime-gen': return <PrimeGeneratorCalc {...props} />;
    case 's02-factor': return <FactorCalc {...props} />;
    case 's02-gcdlcm': return <GcdLcmCalc {...props} />;
    case 's02-combinatorics': return <CombinatoricsCalc {...props} />;
    case 's02-factorial': return <FactorialCalc {...props} />;
    case 's02-power-root': return <PowerRootCalc {...props} />;
    case 's02-logarithm': return <LogarithmCalc {...props} />;
    case 's02-remainder': return <RemainderCalc {...props} />;
    case 's02-base': return <BaseConverterCalc {...props} />;
    case 's02-roman': return <RomanNumeralCalc {...props} />;
    case 's02-algebra': return <AlgebraSolver {...props} />;
    case 's02-linear': return <LinearSolver {...props} />;
    case 's02-quadratic': return <QuadraticSolver {...props} />;
    case 's02-simultaneous': return <SimultaneousSolver {...props} />;
    case 's02-polynomial': return <PolynomialCalc {...props} />;
    case 's02-explog': return <ExpLogCalc {...props} />;
    case 's02-complex': return <ComplexCalc {...props} />;
    case 's02-sequence': return <SequenceCalc {...props} />;
    case 's02-geometry': return <Geometry2DCalc {...props} />;
    case 's02-geometry-3d': return <Geometry3DCalc {...props} />;
    case 's02-triangle': return <TriangleSolverCalc {...props} />;
    case 's02-circle': return <CircleCalc {...props} />;
    case 's02-pythagorean': return <PythagoreanCalc {...props} />;
    case 's02-distance': return <DistanceCalc {...props} />;
    case 's02-midpoint': return <MidpointCalc {...props} />;
    case 's02-slope': return <SlopeCalc {...props} />;
    case 's02-coord': return <CoordGeomCalc {...props} />;
    case 's02-matrix': return <MatrixCalc {...props} />;
    case 's02-stats': return <StatisticsCalc {...props} />;
    case 's02-probability': return <ProbabilityCalc {...props} />;
    case 's02-regression': return <RegressionCalc {...props} />;
    case 's02-trig': return <TrigUnitCircle {...props} />;
    case 's02-calculus': return <CalculusCalc {...props} />;
    case 's02-grapher': return <EquationGrapher {...props} />;
    default: return <ScientificCalc {...props} />;
  }
};

export default Suite02View;
