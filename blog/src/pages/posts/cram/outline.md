# CRAM Outline

## Intro
We are starting to outsource more and more of our reasoning tasks to AI models that are powered by these massive, difficult to interpret transformers. There has been a new push towards understanding how we can improve the “reasoning” capabilities of these models by evaluating them on logic puzzles like Sudoku and Maze. But out of the box, the same transformer models that underly the latest GPT models struggle to solve these puzzles. ((Need one plot of evidence scraped from reputable papers ))

Then looped models came along. A “looped” model is still a transformer, but one where the output of a sequence of transformer blocks is fed back into the input. The goal is that each loop somehow brings you “closer” to the right answer. This unlocked performance on reasoning tasks that we hadn’t seen in standard feedforward models. Looping has been known to similarly improve AI performance across other domains like language.

But there are problems with existing looping models on reasoning tasks. 1) they are massively parameterized for simple logic puzzles, and nobody knows what they’ve learned. 2) the models are extremely slow to train, and 3) need lots of data to learn these puzzles. 

We propose to use a neural network method from the 1980s that solves all of these problems for simple reasoning (shown are speedups for sudoku). 
- Training speed XXX h -> yyy s (>= 1000x faster!)
- Param count 1.8M -> 8000 (>= ZZZx smaller!)
- Inference speed XXX flop -> yyy flop (>= 282x faster!)
- Adaptive compute that works, without a separate halting network
- ((anything else?))

We call this method CRAM: Compact Reasoning Associative Memory.
We can think of CRAM as a trainable Hopfield Network, but instead of memorizing the data / solved puzzles into its weights, it memorizes the pairwise relationships that describe a valid puzzle solution. 

## Background

To explain how CRAM works, lets understand how a neural network will go about solving sudoku at all. 

Looped baselines must learn the following problem: given a sudoku puzzle with clues, transform it into a solution where all the missing numbers are correctly filled in such that each row, column, and box is composed of all unique values. It turns out to be really really hard for a neural network to learn to output a correct sudoku puzzle in one go, which is why looping makes so much sense. These models use millions of parameters to solve sudoku.

But what if I told you we could solve this puzzle using a neural network with only a single parameter?

It ends up being easier to encode the exact rules or **constraints** of sudoku into a neural network. You just need to penalize when same numbers in a row/col/box collide.

This was the idea of Hopfield & Tank's energy-based neural network from the 80's. But 

What you get, then, is a special kind of neural network that has learned to judge if a board is "good" or "bad" (i.e., satisfies the constraints or doesn't). We call this an "energy" and the network that learned it an "energy-based neural network". High energy means the system isn't happy -- lots of constraints aren't met. The goal is to find in a large search space where the energy is low. In other words, *minimizing the energy*.

**Energy and Reasoning**

The energy of CRAM is the same form as 

**Energy**
Energy is the whole reason any of this works. At its simplest, we can think of energy as a scalar where high values of this scalar means "bad" and low values mean "good". Energy is a function of your 

High energy says that the answer is "bad". Low energy that the answer is "good". The main idea around CRAM is this: low energy means good state. Solving a puzzle like sudoku is a "search" from high energy states to low energy states.

“Reasoning” in CRAM is then searching for a state that satisfies the learned constraints.

![](./media/20261124T161633.png)
