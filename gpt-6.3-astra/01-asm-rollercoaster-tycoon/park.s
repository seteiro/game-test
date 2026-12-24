.include "shared.s"
.zerofill __DATA,__bss,map,2304,4
.zerofill __DATA,__bss,dist,4608,4
.zerofill __DATA,__bss,fifo,2304,4
// Walker: tile, next, phase, activity, countdown, colour, queue rank, stride
.zerofill __DATA,__bss,guests,1664,4
.zerofill __DATA,__bss,held,64,4
.globl map,guests,held
.const
roads:
.byte 11,22,11,16, 3,16,19,16, 3,16,3,8, 3,8,14,8, 14,8,14,16
.byte 19,16,19,3, 19,3,6,3, 6,3,6,8, 3,15,4,15, 11,16,11,18
.byte 14,11,19,11, 9,3,9,8, 3,11,0,11,11,22,11,23,11,23,14,23
.byte 6,16,6,20, 19,7,20,7, 11,19,12,19, 14,3,14,1, 255
delta: .long -1,1,-24,24
.text
.p2align 2
.globl park_init
park_init:
 save
 setv QUEUE,0
 setv RATE,827
 setv PRESENT,46
 setv SOLD,0
 setv PARTY,0
 setv SERVED,0
 setv SEED,818
 adrL x19,map
 mov w20,#0
1:
 str wzr,[x19,x20,lsl #2]
 add w20,w20,#1
 cmp w20,#576
 b.lo 1b
 adrL x20,roads
 mov w21,#24
2:
 ldrb w0,[x20],#1
 cmp w0,#255
 b.eq 4f
 ldrb w1,[x20],#1
 ldrb w2,[x20],#1
 ldrb w3,[x20],#1
 madd w4,w1,w21,w0
 madd w5,w3,w21,w2
 cmp w1,w3
 mov w6,#1
 csel w7,w6,w21,eq
 cmp w4,w5
 cneg w7,w7,gt
3:
 str w6,[x19,x4,lsl #2]
 adrL x9,levels
 str wzr,[x9,x4,lsl #2]
 cmp w4,w5
 add w4,w4,w7
 b.ne 3b
 b 2b
4:
 bl routes
 adrL x20,guests
 mov w21,#0
 mov w22,#0
5:
 mov w0,w21
 bl hash
 mov w6,#576
 udiv w7,w0,w6
 msub w22,w7,w6,w0
6:
 cmp w22,#576
 b.lo 7f
 sub w22,w22,#576
7:
 ldr w0,[x19,x22,lsl #2]
 add w22,w22,#1
 cmp w0,#1
 b.ne 6b
 sub w0,w22,#1
 cmp w21,#6
 b.hs 8f
 mov w0,#539
8:
 stp w0,w0,[x20]
 and w1,w21,#1
 stp wzr,w1,[x20,#8]
 mov w0,#31
 mul w0,w0,w21
 stp w0,w21,[x20,#16]
 and w0,w21,#3
 add w0,w0,#4
 stp wzr,w0,[x20,#24]
 adrL x6,held
 strb wzr,[x6,x21]
 cmp w21,#PEOPLE
 b.lo 69f
 // Two blue-uniform employees start on opposite sides of the path loop.
 mov w0,#206
 cmp w21,#PEOPLE
 b.eq 68f
 mov w0,#392
68:
 stp w0,w0,[x20]
 str wzr,[x20,#12]
 mov w0,#4
 str w0,[x20,#28]
 b 9f
69:
 cmp w21,#4
 b.hs 70f
 mov w0,#6
 str w0,[x20,#12]
 mov w0,#95
 madd w0,w0,w21,w0
 str w0,[x20,#16]
 b 9f
70:
 ldr w0,[x28,#CLOSED]
 cbz w0,80f
 cmp w21,#34
 b.lt 80f
 cmp w21,#40
 cset w0,lt
 str w0,[x20,#24]
 // Some riders already bought balloons before the opening shot.
 and w0,w21,#1
 cmp w0,#1
 cset w0,eq
 strb w0,[x6,x21]
 mov w0,#3
 str w0,[x20,#12]
 mov w0,#364
 stp w0,w0,[x20]
 b 9f
80:
 cmp w21,#8
 b.lo 9f
 cmp w21,#16
 b.hs 9f
 mov w0,#363
 stp w0,w0,[x20]
 mov w0,#2
 str w0,[x20,#12]
 sub w0,w21,#8
 str w0,[x20,#24]
 setv QUEUE,8
9:
 add x20,x20,#32
 add w21,w21,#1
 cmp w21,#(PEOPLE+2)
 b.lo 5b
 restore

// Two BFS distance fields allow local routing after a path edit.
.globl routes
routes:
 save
 adrL x19,dist
 ldp w0,w1,[x28,#SX]
 mov w2,#24
 // The blue entrance is one tile west and one tile south of the platform.
 // A custom station with no adjacent path falls back to its platform.
 mov w3,w0
 madd w0,w1,w2,w0
 cbz w3,12f
 cmp w1,#23
 b.hs 12f
 add w3,w0,#23
 adrL x4,map
 ldr w4,[x4,x3,lsl #2]
 cmp w4,#1
 csel w0,w3,w0,eq
12:
 bl flood
 add x19,x19,#2304
 mov w0,#539
 bl flood
 restore

// A relocated station starts empty. Riders return to the entrance path.
.globl relocate
relocate:
 setv QUEUE,0
 setv SEATS,0
 adrL x0,guests
 mov w1,#PEOPLE
1:
 ldr w2,[x0,#12]
 sub w2,w2,#2
 cmp w2,#1
 b.hi 2f
 mov w2,#539
 stp w2,w2,[x0]
 mov w2,#1
 stp wzr,w2,[x0,#8]
2:
 add x0,x0,#32
 subs w1,w1,#1
 b.gt 1b
 ret
flood:
 adrL x1,map
 adrL x2,fifo
 adrL x3,delta
 mov w4,#576
 mov w5,#-1
1:
 subs w4,w4,#1
 str w5,[x19,x4,lsl #2]
 b.ne 1b
 str wzr,[x19,x0,lsl #2]
 str w0,[x2]
 mov w5,#1
2:
 ldr w6,[x2,x4,lsl #2]
 ldr w7,[x19,x6,lsl #2]
 add w7,w7,#1
 mov w8,#0
3:
 ldr w9,[x3,x8,lsl #2]
 add w9,w9,w6
 cmp w9,#576
 b.hs 4f
 mov w11,#24
 udiv w12,w9,w11
 udiv w13,w6,w11
 cmp w8,#2
 b.hs 30f
 cmp w12,w13
 b.ne 4f
30:
 ldr w10,[x1,x9,lsl #2]
 cmp w10,#1
 b.ne 4f
 ldr w10,[x19,x9,lsl #2]
 cmn w10,#1
 b.ne 4f
 str w7,[x19,x9,lsl #2]
 str w9,[x2,x5,lsl #2]
 add w5,w5,#1
4:
 add w8,w8,#1
 cmp w8,#4
 b.lo 3b
 add w4,w4,#1
 cmp w4,w5
 b.lo 2b
 ret

.globl walkers
walkers:
 save
 ldr w0,[x28,#COIN]
 cbz w0,1f
 sub w0,w0,#1
 str w0,[x28,#COIN]
1:
 adrL x19,guests
 mov w20,#(PEOPLE+2)
 adrL x21,delta
 adrL x22,map
Lnext:
 ldr w23,[x19,#12]
 cmp w23,#6
 b.ne 10f
 ldr w0,[x19,#16]
 subs w0,w0,#1
 str w0,[x19,#16]
 b.gt Lstep
 ldr w0,[x28,#PRESENT]
 add w0,w0,#1
 str w0,[x28,#PRESENT]
 mov w0,#1
 str w0,[x19,#12]
 b Lstep
10:
 sub w1,w23,#2
 cmp w1,#1
 b.ls Lstep
 ldr w0,[x19,#16]
 cbz w0,2f
 sub w0,w0,#1
 str w0,[x19,#16]
 cmp w23,#4
 b.lo 2f
 cmp w0,#180
 b.hi Lstep
2:
 ldr w1,[x19,#8]
 ldr w2,[x19,#28]
 add w1,w1,w2
 str w1,[x19,#8]
 cmp w1,#256
 b.lo Lstep
 str wzr,[x19,#8]
 ldr w24,[x19,#4]
 str w24,[x19]
 cmp w20,#2
 b.ls Lwander
 // Balloon stall serves the adjacent path at (11,19).
 cmp w24,#467
 b.ne 21f
 ldr w1,[x19,#20]
 adrL x2,held
 ldrb w3,[x2,x1]
 cbnz w3,21f
 mov w3,#1
 strb w3,[x2,x1]
 ldr w1,[x28,#CASH]
 add w1,w1,#2
 str w1,[x28,#CASH]
 ldr w1,[x28,#SOLD]
 add w1,w1,#1
 str w1,[x28,#SOLD]
21:
 cbnz w23,3f
 cbnz w0,Lwander
 mov w23,#1
 str w23,[x19,#12]
3:
 adrL x25,dist
 cmp w23,#4
 b.lo 4f
 add x25,x25,#2304
4:
 ldr w26,[x25,x24,lsl #2]
 cmn w26,#1
 b.eq Lwander
 cbnz w26,Lseek
 cmp w23,#1
 b.ne Lreset
 ldr w0,[x28,#SIGNAL]
 cmp w0,#2
 b.ne Lreset
 ldr w0,[x28,#QUEUE]
 cmp w0,#14
 b.hs Lreset
 str w0,[x19,#24]
 add w0,w0,#1
 str w0,[x28,#QUEUE]
 mov w1,#2
 str w1,[x19,#12]
 b Lstep
Lreset:
 // A returned visitor occasionally leaves before the next party arrives.
 cmp w23,#4
 b.lo 10f
 ldr w0,[x28,#PRESENT]
 cmp w0,#34
 b.ls 10f
 sub w0,w0,#1
 str w0,[x28,#PRESENT]
 mov w0,#6
 str w0,[x19,#12]
 mov w0,#21
 mul w0,w0,w20
 add w0,w0,#120
 str w0,[x19,#16]
 b Lstep
10:
 str wzr,[x19,#12]
 mov w1,#350
 str w1,[x19,#16]
Lwander:
 mov x25,#0
Lseek:
 ldr w0,[x28,#SEED]
 mov w1,#25173
 mul w0,w0,w1
 add w0,w0,#191
 str w0,[x28,#SEED]
 lsr w0,w0,#14
 mov w1,#4
5:
 and w2,w0,#3
 ldr w3,[x21,x2,lsl #2]
 add w3,w3,w24
 cmp w3,#576
 b.hs 7f
 cmp w2,#2
 b.hs 6f
 mov w4,#24
 udiv w5,w3,w4
 udiv w6,w24,w4
 cmp w5,w6
 b.ne 7f
6:
 cbz x25,8f
 ldr w4,[x25,x3,lsl #2]
 cmp w4,w26
 b.lo 9f
 b 7f
8:
 ldr w4,[x22,x3,lsl #2]
 cmp w4,#1
 b.eq 9f
7:
 add w0,w0,#1
 subs w1,w1,#1
 b.gt 5b
 b Lstep
9:
 str w3,[x19,#4]
Lstep:
 add x19,x19,#32
 subs w20,w20,#1
 b.gt Lnext
 restore

// Board in queue order, two guests per coach.
.globl board
board:
 ldr w0,[x28,#STOP]
 tst w0,#7
 b.ne 9f
 ldr w1,[x28,#SEATS]
 cmp w1,#10
 b.hs 9f
 ldr w2,[x28,#QUEUE]
 cbz w2,9f
 sub w2,w2,#1
 str w2,[x28,#QUEUE]
 add w1,w1,#1
 str w1,[x28,#SEATS]
 ldp w1,w2,[x28,#CASH]
 add w1,w1,w2
 str w1,[x28,#CASH]
 setv COIN,56
 setv SFX,2
 ldr w0,[x28,#SERVED]
 add w0,w0,#1
 str w0,[x28,#SERVED]
 adrL x0,guests
 mov w1,#PEOPLE
1:
 ldr w2,[x0,#12]
 cmp w2,#2
 b.ne 3f
 ldr w3,[x0,#24]
 cbnz w3,2f
 mov w2,#3
 str w2,[x0,#12]
 ldr w2,[x28,#CARID]
 str w2,[x0,#24]
 b 3f
2:
 sub w3,w3,#1
 str w3,[x0,#24]
3:
 add x0,x0,#32
 subs w1,w1,#1
 b.gt 1b
9: ret

.globl unload
unload:
 setv SEATS,0
 adrL x0,guests
 mov w1,#PEOPLE
 ldr w2,[x28,#NAUSEA]
 ldr w3,[x28,#RATE]
 ldr w9,[x28,#CARID]
 ldp w10,w11,[x28,#SX]
 mov w12,#24
 madd w10,w11,w12,w10
 sub w11,w10,#25
 cmp w11,#576
 b.hs 10f
 adrL x12,map
 ldr w12,[x12,x11,lsl #2]
 cmp w12,#1
 csel w10,w11,w10,eq
10:
 mov w13,#0
 mov w14,#180
1:
 ldr w4,[x0,#12]
 cmp w4,#3
 b.ne 3f
 ldr w4,[x0,#24]
 cmp w4,w9
 b.ne 3f
 stp w10,w10,[x0]
 str wzr,[x0,#8]
 mov w4,#4
 add w3,w3,#3
 and w5,w1,#3
 add w5,w5,w5,lsl #3
 add w5,w5,#30
 cmp w2,w5
 b.lo 2f
 mov w4,#5
 sub w3,w3,#7
2:
 str w4,[x0,#12]
 cmp w4,#4
 b.ne 11f
 ldr w6,[x0,#20]
 adrL x7,held
 ldrb w8,[x7,x6]
 cbz w8,11f
 strb wzr,[x7,x6]
 add w13,w13,#1
11:
 // Stagger the exit so passengers do not all occupy the doorway at once.
 str w14,[x0,#16]
 add w14,w14,#14
3:
 add x0,x0,#32
 subs w1,w1,#1
 b.gt 1b
 mov w4,#999
 cmp w3,w4
 csel w3,w3,w4,lt
 cmp w3,#0
 csel w3,w3,wzr,gt
 str w3,[x28,#RATE]
 cbz w13,4f
 str w13,[x28,#PARTY]
 setv RELEASE,245
 setv NEWS,6
 setv SCROLL,0
4:
 ret
