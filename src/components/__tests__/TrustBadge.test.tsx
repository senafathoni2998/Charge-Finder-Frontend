import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import TrustBadge from '../TrustBadge';

describe('TrustBadge', () => {
    // Three states that must stay distinct. Collapsing the middle one into either
    // neighbour is the failure mode this component exists to avoid.
    it('renders nothing when nobody has reported', () => {
        const { container } = render(<TrustBadge score={null} sampleCount={0} />);
        expect(container).toBeEmptyDOMElement();
    });

    it('shows the count, not a score, when there are too few reports', () => {
        render(<TrustBadge score={null} sampleCount={2} />);

        // A number from two reports looks exactly as authoritative as one from
        // two hundred, and a confident wrong answer sends someone to a charger
        // that does not work.
        expect(screen.getByText('2 report')).toBeInTheDocument();
        expect(screen.queryByText(/% works/)).not.toBeInTheDocument();
    });

    it('shows the score once the server says it is confident', () => {
        render(<TrustBadge score={88} sampleCount={12} />);
        expect(screen.getByText('88% works')).toBeInTheDocument();
    });

    it('treats a zero score as a real answer, not as missing data', () => {
        // "Everyone says it's broken" is the single most useful thing this can
        // say. Falsy-checking the score would hide exactly that.
        render(<TrustBadge score={0} sampleCount={9} />);
        expect(screen.getByText('0% works')).toBeInTheDocument();
    });

    // Three people who could not charge are too few for a score, and a good score can be from
    // before it broke. Neither may hide what happened this week.
    it.each([
        ['too few reports for a score', null, 3],
        ['a good score', 88, 12],
    ])('says that a station is not working, with %s', (_, score, sampleCount) => {
        render(<TrustBadge score={score} sampleCount={sampleCount} broken />);
        expect(screen.getByText('Reported as not working')).toBeInTheDocument();
        expect(screen.getByLabelText(/In the last week more drivers could not charge here/)).toBeInTheDocument();
        expect(screen.queryByText(/% works|3 report/)).not.toBeInTheDocument();
    });

    it('does not say so in the green of a good score', () => {
        render(
            <>
                <TrustBadge score={10} sampleCount={9} />
                <TrustBadge score={88} sampleCount={12} broken />
            </>
        );
        const colour = (text: string) => getComputedStyle(screen.getByText(text).parentElement!).color;
        expect(colour('Reported as not working')).toBe(colour('10% works'));
    });

    // The tooltip is mouse-only, so without this a screen-reader user gets a bare
    // percentage with no indication of how much evidence is behind it.
    it('carries the evidence count in its accessible name', () => {
        render(<TrustBadge score={88} sampleCount={12} />);

        expect(
            screen.getByLabelText(/88% works\. Based on 12 recent driver reports/)
        ).toBeInTheDocument();
    });

    it('explains itself when withholding a score', () => {
        render(<TrustBadge score={null} sampleCount={2} />);

        expect(
            screen.getByLabelText(/Not enough reports yet to show a score/)
        ).toBeInTheDocument();
    });
});
