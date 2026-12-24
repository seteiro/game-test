.include "shared.s"
// Cell record: entry X,Y,elevation,heading,part. Samples: screen X,Y,depth,part.
// Directions clockwise from SE. Parts are zero-based toolbar indices.
.zerofill __DATA,__bss,cells,8192,4
.zerofill __DATA,__bss,samples,32800,4
.globl cells,samples,steps
.const
steps: .long 1,0,0,1,-1,0,0,-1
basis: .long 12,6,-12,6,-12,-6,12,-6
// Station, straight, lift, descent, left, right, thrust, brake.
coast:
.byte 0,0,0,2,2,2,2,2,2,2,5
.byte 1,3,3,3,3,3,3,3,1,1,1,1,5
.byte 1,2,2,2,1,3,3,3,5
.byte 1,1,7,1,5
.byte 2,2,1,1,4
.byte 1,3,3,4
.byte 6,1,2,2,1,3,3,1,5
.byte 7,7,1,5
.byte 1,1,255
flash:
.byte 0,0,0,2,2,2,2,2,2,2,5
.byte 6,3,3,3,3,3,3,3,6,7,1,5
.byte 1,2,2,2,2,1,1,5
.byte 3,3,3,3,7,7,5
.byte 2,2,1,4
.byte 3,3,4
.byte 6,1,1,2,2,1,3,3,5
.byte 7,5
.byte 1,1,255
breakaway:
.byte 0,0,0,2,2,2,2,2,2,2,5
.byte 6,3,3,3,3,3,3,3,6,255
.text
.p2align 2
.globl preset
preset:
 save
 str w0,[x28,#MODE]
 adrL x19,coast
 cmp w0,#1
 b.ne 1f
 adrL x19,flash
1:
 cmp w0,#2
 b.ne 2f
 adrL x19,breakaway
2:
 setv COUNT,0
 setv CLOSED,0
 setv TX,4
 setv TY,15
 setv TD,3
 setv TH,0
 setv SX,4
 setv SY,15
 setv STARTD,3
 setv FACING,3
 setv DIRTY,0
 setv ZOOM,0
 setv TOOL,1
 setv NOTICE,0
 setv MAXH,0
 bl terrain_init
3:
 ldrb w0,[x19],#1
 cmp w0,#255
 b.eq 4f
 bl append
 b 3b
4:
 bl park_init
 bl dispatch
 setv POS,0
 mov w0,#64
 ldr w1,[x28,#MODE]
 cmp w1,#2
 b.ne 5f
 mov w0,#107
5:
 scvtf s0,w0
 str s0,[x28,#POS]
 setv STOP,0
 ldr w0,[x28,#CLOSED]
 cbz w0,6f
 setv SEATS,10
 ldr w0,[x28,#SECOND]
 cbz w0,6f
 setv SEATS2,6
6:
 ldr w0,[x28,#SIGNAL]
 bl announce
 restore

.globl dispatch
dispatch:
 ldr w0,[x28,#CLOSED]
 add w0,w0,#1
 str w0,[x28,#SIGNAL]
 setv RUN,1
 setv AIR,0
 setv COIN,0
 setv LAPS,0
 setv PEAK,0
 setv SPEED,0
 setv EXC,0
 setv INTEN,0
 setv NAUSEA,0
 setv CHAIN,0
 setv MAXG,10
 setv MAXLAT,0
 setv FORCE,10
 setv STOP,75
 setv SEATS,0
 fmov s0,#20.0
 str s0,[x28,#POS]
 fmov s0,#6.0
 str s0,[x28,#VEL]
 b setup_trains

// Append a single cell. The construction cursor is always the next valid entry.
.globl append
append:
 save
 mov w23,w0
 ldp w19,w20,[x28,#TX]
 ldp w21,w22,[x28,#TH]
 ldr w24,[x28,#COUNT]
 cmp w24,#CAP
 b.hs Lbad
 cmp w19,#GRID
 b.hs Lbad
 cmp w20,#GRID
 b.hs Lbad
 ldr w6,[x28,#CLOSED]
 cbnz w6,Lbad
 mov w25,w22
 mov w26,w21
 cmp w23,#4
 b.ne 1f
 sub w25,w22,#1
1:
 cmp w23,#5
 b.ne 2f
 add w25,w22,#1
2:
 and w25,w25,#3
 cmp w23,#2
 b.ne 3f
 add w26,w21,#1
3:
 cmp w23,#3
 b.ne 4f
 sub w26,w21,#1
4:
 cmp w26,#10
 b.hi Lbad
 adrL x6,cells
 add x6,x6,x24,lsl #5
 stp w19,w20,[x6]
 stp w21,w22,[x6,#8]
 str w23,[x6,#16]
 ldr w6,[x28,#MAXH]
 cmp w26,w6
 csel w6,w26,w6,gt
 str w6,[x28,#MAXH]
 project w0,w1,w19,w20
 adrL x2,basis
 ldr w11,[x28,#ANGLE]
 add w4,w22,w11
 add w5,w25,w11
 and w4,w4,#3
 and w5,w5,#3
 add x3,x2,x4,lsl #3
 add x2,x2,x5,lsl #3
 // Grade an excavation through the bank for a newly laid right of way.
 adrL x6,levels
 mov w7,#24
 madd w7,w20,w7,w19
 str wzr,[x6,x7,lsl #2]
 ldp w4,w5,[x3]
 ldp w6,w7,[x2]
 adrL x8,samples
 add x8,x8,x24,lsl #7
 sub w9,w26,w21
 mov w10,#0
 // Quadratic Bezier through the centre control point, t = i/8.
5:
 mov w11,#8
 sub w11,w11,w10
 mul w11,w11,w11
 mul w12,w10,w10
 mul w13,w12,w6
 msub w13,w11,w4,w13
 mul w14,w12,w7
 msub w14,w11,w5,w14
 add w13,w13,#32
 add w14,w14,#32
 add w13,w0,w13,asr #6
 add w14,w1,w14,asr #6
 lsl w15,w21,#3
 madd w15,w10,w9,w15
 sub w15,w15,w15,lsl #3
 add w15,w15,#2
 add w15,w14,w15,asr #2
 sub w15,w15,#8
 stp w13,w15,[x8]
 stp w14,w23,[x8,#8]
 add x8,x8,#16
 add w10,w10,#1
 cmp w10,#8
 b.le 5b
 // A three-point transition eases a change in grade without moving the
 // centre of a support. The neighbours are on the same continuous track.
 cbz w24,10f
 adrL x8,samples
 add x8,x8,x24,lsl #7
 ldur w0,[x8,#-36]
 cmp w0,w23
 b.eq 10f
 ldur w1,[x8,#-28]
 ldr w2,[x8,#36]
 ldr w3,[x8,#4]
 add w1,w1,w2
 add w1,w1,w3,lsl #1
 add w1,w1,#2
 asr w1,w1,#2
 str w1,[x8,#4]
10:
 adrL x6,steps
 add x6,x6,x25,lsl #3
 ldp w6,w7,[x6]
 add w19,w19,w6
 add w20,w20,w7
 stp w19,w20,[x28,#TX]
 stp w26,w25,[x28,#TH]
 add w24,w24,#1
 str w24,[x28,#COUNT]
 ldp w6,w7,[x28,#SX]
 cmp w19,w6
 ccmp w20,w7,#0,eq
 b.ne 6f
 ldr w6,[x28,#STARTD]
 cmp w25,w6
 ccmp w26,#0,#0,eq
 cset w6,eq
 str w6,[x28,#CLOSED]
6:
 mov w0,#1
 restore
Lbad:
 setv NOTICE,90
 mov w0,#0
 restore

// Truncate at cell index w0. Rebuild the cached endpoint for an open track.
.globl trim
trim:
 save
 mov w19,w0
 setv SECOND,0
 setv SIGNAL,0
 setv HEIGHTM,0
 setv NEWS,9
 setv SCROLL,0
 setv PEAK,0
 setv DIRTY,1
 setv ZOOM,0
 setv SPEED,0
 setv CHAIN,0
 setv STOP,0
 setv FORCE,10
 setv EXC,0
 setv INTEN,0
 setv NAUSEA,0
 setv COIN,0
 setv CLOSED,0
 setv RUN,0
 setv AIR,0
 setv POS,0
 setv MAXH,0
 adrL x20,cells
 setv COUNT,0
 ldp w6,w7,[x28,#SX]
 stp w6,w7,[x28,#TX]
 ldr w6,[x28,#STARTD]
 str w6,[x28,#TD]
 setv TH,0
 cbz w19,2f
1:
 ldr w0,[x20,#16]
 bl append
 add x20,x20,#32
 subs w19,w19,#1
 b.gt 1b
2: restore

// Reproject the complete spline without touching either train or the timer.
.globl rebuild
rebuild:
 save
 ldr w19,[x28,#COUNT]
 setv CLOSED,0
 setv COUNT,0
 ldp w6,w7,[x28,#SX]
 stp w6,w7,[x28,#TX]
 ldr w6,[x28,#STARTD]
 str w6,[x28,#TD]
 setv TH,0
 adrL x20,cells
 cbz w19,2f
1:
 ldr w0,[x20,#16]
 bl append
 add x20,x20,#32
 subs w19,w19,#1
 b.gt 1b
2: restore
